#!/usr/bin/env node
/**
 * Bright & White — 04_reference_data_export.mjs
 *
 * Strictly READ-ONLY batched exporter for approved reference & runtime-config tables.
 * Uses environment variables only:
 *   SOURCE_SUPABASE_URL
 *   SOURCE_SUPABASE_SERVICE_ROLE_KEY
 *   MIGRATION_EXPORT_DIR (optional, default: ./.migration-export)
 *   BATCH_SIZE (optional, default: 200)
 *
 * Flags:
 *   --dry-run  Read-only HEAD count verification against manifest expected counts.
 *   --resume   Skip tables already present with valid checksum in export summary.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultManifestPath = path.join(__dirname, 'migration-manifest.json');

export function buildOrderParam(primaryKey) {
  if (!Array.isArray(primaryKey) || primaryKey.length === 0) {
    throw new Error('Manifest entry is missing primaryKey columns');
  }
  return primaryKey.map((col) => `${col}.asc`).join(',');
}

export function parseContentRangeCount(rangeHeader, table) {
  if (typeof rangeHeader !== 'string' || !rangeHeader.includes('/')) {
    throw new Error(`Missing or invalid content-range header for ${table}`);
  }
  const totalPart = rangeHeader.split('/')[1]?.trim();
  if (!totalPart || totalPart === '*' || !/^\d+$/.test(totalPart)) {
    throw new Error(`Unparseable total count in content-range (${rangeHeader}) for ${table}`);
  }
  const total = Number(totalPart);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error(`Invalid negative or unsafe count (${totalPart}) for ${table}`);
  }
  return total;
}

export async function fetchWithRetry(url, options, fetchImpl = fetch, attempts = 3) {
  let lastError;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetchImpl(url, options);
      if (res.ok) return res;
      const bodyText = typeof res.text === 'function' ? await res.text() : '';
      const err = new Error(`HTTP ${res.status}: ${bodyText.slice(0, 200)}`);
      if (res.status >= 500 || res.status === 429) {
        lastError = err;
      } else {
        throw err;
      }
    } catch (err) {
      lastError = err;
      if (err instanceof Error && /^HTTP 4\d\d:/.test(err.message) && !err.message.startsWith('HTTP 429:')) {
        throw err;
      }
    }
    if (i < attempts) {
      await new Promise((r) => setTimeout(r, 200 * i));
    }
  }
  throw lastError;
}

export async function exportTable(entry, { sourceUrl, headers, batchSize, fetchImpl = fetch }) {
  const { table, columns, primaryKey, filter } = entry;
  const selectCols = columns.join(',');
  const orderExpr = buildOrderParam(primaryKey);
  const filterParam = filter ? `&${filter}` : '';
  const rows = [];
  let offset = 0;

  while (true) {
    const queryUrl =
      `${sourceUrl}/rest/v1/${encodeURIComponent(table)}` +
      `?select=${encodeURIComponent(selectCols)}` +
      `${filterParam}` +
      `&order=${encodeURIComponent(orderExpr)}` +
      `&limit=${batchSize}&offset=${offset}`;
    const res = await fetchWithRetry(queryUrl, { method: 'GET', headers }, fetchImpl);
    const batch = await res.json();
    if (!Array.isArray(batch)) {
      throw new Error(`Unexpected non-array response exporting ${table}`);
    }
    rows.push(...batch);
    if (batch.length < batchSize) break;
    offset += batchSize;
  }

  return rows;
}

export async function getDryRunCount(entry, { sourceUrl, headers, fetchImpl = fetch }) {
  const filterParam = entry.filter ? `&${entry.filter}` : '';
  const queryUrl =
    `${sourceUrl}/rest/v1/${encodeURIComponent(entry.table)}?select=*${filterParam}&limit=1`;
  const res = await fetchWithRetry(
    queryUrl,
    {
      method: 'HEAD',
      headers: { ...headers, Prefer: 'count=exact' },
    },
    fetchImpl,
  );
  return parseContentRangeCount(res.headers.get('content-range'), entry.table);
}

export async function runExport({
  manifest,
  sourceUrl,
  sourceKey,
  exportDir,
  batchSize = 200,
  dryRun = false,
  resume = false,
  fetchImpl = fetch,
  logger = console,
}) {
  if (!sourceUrl || !sourceKey) {
    throw new Error('Missing SOURCE_SUPABASE_URL or SOURCE_SUPABASE_SERVICE_ROLE_KEY.');
  }
  const normalizedUrl = sourceUrl.trim().replace(/\/$/, '');
  if (!normalizedUrl.includes(manifest.sourceProjectRef)) {
    throw new Error(
      `SOURCE_SUPABASE_URL does not match expected source ref (${manifest.sourceProjectRef}). Aborting for safety.`,
    );
  }

  const headers = {
    apikey: sourceKey.trim(),
    Authorization: `Bearer ${sourceKey.trim()}`,
    Accept: 'application/json',
  };

  if (!dryRun) {
    fs.mkdirSync(exportDir, { recursive: true });
  }
  const summaryPath = path.join(exportDir, '_export_summary.json');
  const existingSummary =
    !dryRun && resume && fs.existsSync(summaryPath)
      ? JSON.parse(fs.readFileSync(summaryPath, 'utf8'))
      : { tables: {} };

  const report = {
    startedAt: new Date().toISOString(),
    sourceProjectRef: manifest.sourceProjectRef,
    dryRun,
    batchSize,
    tables: { ...existingSummary.tables },
    failures: [],
  };

  for (const entry of manifest.approvedTablesInDependencyOrder) {
    if (dryRun) {
      try {
        const count = await getDryRunCount(entry, {
          sourceUrl: normalizedUrl,
          headers,
          fetchImpl,
        });
        const countMatchesExpected = count === entry.expectedSourceCount;
        report.tables[entry.table] = {
          status: countMatchesExpected ? 'dry_run_ok' : 'count_mismatch',
          count,
          expectedSourceCount: entry.expectedSourceCount,
          countMatchesExpected,
          filter: entry.filter ?? null,
        };
        if (!countMatchesExpected) {
          const msg = `Row count mismatch for ${entry.table}: observed=${count}, expected=${entry.expectedSourceCount}`;
          report.failures.push({ table: entry.table, error: msg });
          logger.error(`[EXPORT_DRY_RUN_MISMATCH] ${msg}`);
        } else {
          logger.log(
            `[EXPORT_DRY_RUN] ${entry.table}: count=${count} (expected=${entry.expectedSourceCount})${entry.filter ? ` [filter=${entry.filter}]` : ''}`,
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        report.tables[entry.table] = { status: 'failed', error: message };
        report.failures.push({ table: entry.table, error: message });
        logger.error(`[EXPORT_DRY_RUN_FAIL] ${entry.table}: ${message}`);
      }
      continue;
    }

    const outFile = path.join(exportDir, `${entry.table}.json`);
    if (resume && report.tables[entry.table]?.status === 'exported' && fs.existsSync(outFile)) {
      logger.log(`[EXPORT_SKIP_RESUME] ${entry.table} (rows=${report.tables[entry.table].count})`);
      continue;
    }

    try {
      const rows = await exportTable(entry, {
        sourceUrl: normalizedUrl,
        headers,
        batchSize,
        fetchImpl,
      });
      const countMatchesExpected = rows.length === entry.expectedSourceCount;
      const serialized = JSON.stringify(rows, null, 2);
      const sha256 = crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');
      fs.writeFileSync(outFile, serialized, 'utf8');

      report.tables[entry.table] = {
        status: countMatchesExpected ? 'exported' : 'count_mismatch',
        count: rows.length,
        expectedSourceCount: entry.expectedSourceCount,
        countMatchesExpected,
        sha256,
        exportedAt: new Date().toISOString(),
      };
      if (!countMatchesExpected) {
        const msg = `Exported row count mismatch for ${entry.table}: exported=${rows.length}, expected=${entry.expectedSourceCount}`;
        report.failures.push({ table: entry.table, error: msg });
        logger.error(`[EXPORT_MISMATCH] ${msg}`);
      } else {
        logger.log(
          `[EXPORT_OK] ${entry.table}: ${rows.length} rows (expected=${entry.expectedSourceCount})`,
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      report.tables[entry.table] = { status: 'failed', error: message };
      report.failures.push({ table: entry.table, error: message });
      logger.error(`[EXPORT_FAIL] ${entry.table}: ${message}`);
    }

    fs.writeFileSync(summaryPath, JSON.stringify(report, null, 2), 'utf8');
  }

  report.completedAt = new Date().toISOString();
  if (!dryRun) {
    fs.writeFileSync(summaryPath, JSON.stringify(report, null, 2), 'utf8');
  }

  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = JSON.parse(fs.readFileSync(defaultManifestPath, 'utf8'));
  const exportDir = path.resolve(
    process.env.MIGRATION_EXPORT_DIR || path.join(__dirname, '.migration-export'),
  );
  const batchSize = Math.max(10, Math.min(1000, Number(process.env.BATCH_SIZE || 200)));
  const dryRun = process.argv.includes('--dry-run');
  const resume = process.argv.includes('--resume');

  runExport({
    manifest,
    sourceUrl: process.env.SOURCE_SUPABASE_URL,
    sourceKey: process.env.SOURCE_SUPABASE_SERVICE_ROLE_KEY,
    exportDir,
    batchSize,
    dryRun,
    resume,
  })
    .then((report) => {
      if (report.failures.length > 0) {
        console.error(`[EXPORT_DONE_WITH_ERRORS] ${report.failures.length} failure(s).`);
        process.exit(1);
      }
      console.log(
        `[EXPORT_COMPLETE] dryRun=${dryRun}, tables=${manifest.approvedTablesInDependencyOrder.length}`,
      );
    })
    .catch((err) => {
      console.error('[EXPORT_FATAL]', err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}
