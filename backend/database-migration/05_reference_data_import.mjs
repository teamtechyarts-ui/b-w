#!/usr/bin/env node
/**
 * Bright & White — 05_reference_data_import.mjs
 *
 * Idempotent, FK-ordered, batched importer for approved reference & runtime-config tables.
 * Enforces:
 *   - Explicit target ref guard (never writes to source project).
 *   - SHA-256 checksum & row-count verification against _export_summary.json.
 *   - Defense-in-depth secret rejection for system_configurations (is_secret === false only).
 *   - Strict HTTP status & content-range checking (never treats errors as empty target).
 *   - Verified empty target tables before import (aborts instead of overwriting existing data).
 *   - Full Auth user UUID verification before profiles import.
 *
 * Required environment variables:
 *   TARGET_SUPABASE_URL
 *   TARGET_SUPABASE_SERVICE_ROLE_KEY
 * Optional:
 *   MIGRATION_EXPORT_DIR (default: ./.migration-export)
 *   BATCH_SIZE (default: 100)
 *
 * Flags:
 *   --dry-run   Validate checksums, target table emptiness, Auth UUIDs, and secret rules without writes.
 *   --resume    Skip tables already marked completed in _import_checkpoint.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseContentRangeCount } from './04_reference_data_export.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultManifestPath = path.join(__dirname, 'migration-manifest.json');

export function sanitizeRowKey(row, primaryKey) {
  return primaryKey.map((k) => `${k}=${String(row[k] ?? 'null').slice(0, 8)}...`).join(',');
}

export function validateSystemConfigurationRows(rows) {
  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx];
    if (typeof row?.is_secret !== 'boolean') {
      throw new Error(
        `Invalid system_configurations row at index ${idx}: missing or non-boolean is_secret`,
      );
    }
    if (row.is_secret !== false) {
      throw new Error(
        `Refusing to import secret system_configurations row (config_key=${String(row.config_key ?? 'unknown')})`,
      );
    }
  }
}

export function verifyExportChecksum(entry, exportDir, summary, approvedTableSet) {
  if (!approvedTableSet.has(entry.table)) {
    throw new Error(`Table ${entry.table} is not in the approved migration manifest`);
  }
  if (!summary || typeof summary !== 'object' || !summary.tables) {
    throw new Error('Missing or invalid _export_summary.json');
  }
  const summaryEntry = summary.tables[entry.table];
  if (!summaryEntry || summaryEntry.status !== 'exported') {
    throw new Error(`Missing completed export summary entry for ${entry.table}`);
  }
  if (typeof summaryEntry.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(summaryEntry.sha256)) {
    throw new Error(`Missing or invalid SHA-256 checksum in _export_summary.json for ${entry.table}`);
  }

  const filePath = path.join(exportDir, `${entry.table}.json`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing export file for ${entry.table}`);
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const computedSha256 = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
  if (computedSha256.toLowerCase() !== summaryEntry.sha256.toLowerCase()) {
    throw new Error(
      `SHA-256 checksum mismatch for ${entry.table}: expected=${summaryEntry.sha256}, computed=${computedSha256}`,
    );
  }

  const rows = JSON.parse(raw);
  if (!Array.isArray(rows)) {
    throw new Error(`Exported payload for ${entry.table} is not a JSON array`);
  }
  if (rows.length !== summaryEntry.count) {
    throw new Error(
      `Row count mismatch vs summary for ${entry.table}: file=${rows.length}, summary=${summaryEntry.count}`,
    );
  }
  if (rows.length !== entry.expectedSourceCount) {
    throw new Error(
      `Row count mismatch vs manifest for ${entry.table}: file=${rows.length}, expected=${entry.expectedSourceCount}`,
    );
  }

  if (entry.table === 'system_configurations') {
    validateSystemConfigurationRows(rows);
  }

  return rows;
}

export async function getTargetCount(table, { targetUrl, targetKey, fetchImpl = fetch }) {
  const res = await fetchImpl(
    `${targetUrl}/rest/v1/${encodeURIComponent(table)}?select=*&limit=1`,
    {
      method: 'HEAD',
      headers: {
        apikey: targetKey,
        Authorization: `Bearer ${targetKey}`,
        Prefer: 'count=exact',
      },
    },
  );
  if (!res.ok) {
    const bodyText = typeof res.text === 'function' ? await res.text() : '';
    throw new Error(
      `Failed querying target table ${table}: HTTP ${res.status} ${bodyText.slice(0, 160)}`.trim(),
    );
  }
  return parseContentRangeCount(res.headers.get('content-range'), table);
}

export async function verifyTargetAuthUsers(
  exportedProfiles,
  expectedAuthCount,
  { targetUrl, targetKey, fetchImpl = fetch },
) {
  const targetAuthIds = new Set();
  let page = 1;
  while (true) {
    const res = await fetchImpl(
      `${targetUrl}/auth/v1/admin/users?page=${page}&per_page=100`,
      {
        method: 'GET',
        headers: {
          apikey: targetKey,
          Authorization: `Bearer ${targetKey}`,
        },
      },
    );
    if (!res.ok) {
      const bodyText = typeof res.text === 'function' ? await res.text() : '';
      throw new Error(
        `Failed verifying target Auth users: HTTP ${res.status} ${bodyText.slice(0, 160)}`.trim(),
      );
    }
    const payload = await res.json();
    const batch = Array.isArray(payload?.users) ? payload.users : [];
    for (const u of batch) {
      if (u?.id) targetAuthIds.add(u.id);
    }
    if (batch.length < 100) break;
    page += 1;
  }

  if (targetAuthIds.size < expectedAuthCount) {
    throw new Error(
      `Target Auth users incomplete: found=${targetAuthIds.size}, expected=${expectedAuthCount}`,
    );
  }

  let missingProfileUuids = 0;
  for (const profile of exportedProfiles) {
    if (!targetAuthIds.has(profile.id)) {
      missingProfileUuids += 1;
    }
  }
  if (missingProfileUuids > 0) {
    throw new Error(
      `Target Auth UUID mismatch: ${missingProfileUuids} exported profile UUID(s) are missing from target auth.users`,
    );
  }

  return { targetAuthUserCount: targetAuthIds.size, matchedProfiles: exportedProfiles.length };
}

async function upsertBatchWithRetry(
  table,
  onConflict,
  batch,
  { targetUrl, headers, fetchImpl = fetch, attempts = 3 },
) {
  const endpoint =
    `${targetUrl}/rest/v1/${encodeURIComponent(table)}` +
    `?on_conflict=${encodeURIComponent(onConflict)}`;
  let lastError;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(batch),
      });
      if (res.ok) return { ok: true };
      const errText = typeof res.text === 'function' ? await res.text() : '';
      if (res.status >= 500 || res.status === 429) {
        lastError = new Error(`HTTP ${res.status}: ${errText.slice(0, 240)}`);
      } else {
        return { ok: false, error: `HTTP ${res.status}: ${errText.slice(0, 240)}` };
      }
    } catch (err) {
      lastError = err;
    }
    if (i < attempts) {
      await new Promise((r) => setTimeout(r, 200 * i));
    }
  }
  return { ok: false, error: lastError instanceof Error ? lastError.message : String(lastError) };
}

export async function runImport({
  manifest,
  targetUrl,
  targetKey,
  exportDir,
  batchSize = 100,
  dryRun = false,
  resume = false,
  fetchImpl = fetch,
  logger = console,
}) {
  if (!targetUrl || !targetKey) {
    throw new Error('Missing TARGET_SUPABASE_URL or TARGET_SUPABASE_SERVICE_ROLE_KEY.');
  }
  const normalizedUrl = targetUrl.trim().replace(/\/$/, '');
  const trimmedKey = targetKey.trim();

  if (normalizedUrl.includes(manifest.sourceProjectRef)) {
    throw new Error(
      `TARGET_SUPABASE_URL points to SOURCE project (${manifest.sourceProjectRef}). Refusing to run.`,
    );
  }
  if (!normalizedUrl.includes(manifest.targetProjectRef)) {
    throw new Error(
      `TARGET_SUPABASE_URL does not match expected target ref (${manifest.targetProjectRef}).`,
    );
  }

  const summaryPath = path.join(exportDir, '_export_summary.json');
  if (!fs.existsSync(summaryPath)) {
    throw new Error(`Missing export summary file: ${summaryPath}`);
  }
  const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
  const approvedTableSet = new Set(manifest.approvedTablesInDependencyOrder.map((e) => e.table));

  const checkpointPath = path.join(exportDir, '_import_checkpoint.json');
  const checkpoint =
    resume && fs.existsSync(checkpointPath)
      ? JSON.parse(fs.readFileSync(checkpointPath, 'utf8'))
      : { tables: {} };

  const headers = {
    apikey: trimmedKey,
    Authorization: `Bearer ${trimmedKey}`,
    'Content-Type': 'application/json',
    // Never silently overwrite existing target rows
    Prefer: 'resolution=ignore-duplicates,return=minimal',
  };

  const report = {
    startedAt: new Date().toISOString(),
    targetProjectRef: manifest.targetProjectRef,
    dryRun,
    tables: { ...checkpoint.tables },
    errors: [],
  };

  // Phase 1: Validate all exported files (SHA-256, counts, secret filter) and target preconditions BEFORE any write
  const verifiedData = new Map();
  for (const entry of manifest.approvedTablesInDependencyOrder) {
    const rows = verifyExportChecksum(entry, exportDir, summary, approvedTableSet);
    verifiedData.set(entry.table, rows);

    const alreadyImportedViaResume =
      resume && !dryRun && report.tables[entry.table]?.status === 'imported';
    const targetBefore = await getTargetCount(entry.table, {
      targetUrl: normalizedUrl,
      targetKey: trimmedKey,
      fetchImpl,
    });

    if (!alreadyImportedViaResume && targetBefore > 0) {
      throw new Error(
        `Target table ${entry.table} is not empty (existingRows=${targetBefore}). Aborting to prevent overwriting existing data.`,
      );
    }

    if (dryRun) {
      report.tables[entry.table] = {
        status: 'dry_run_ok',
        exportRows: rows.length,
        targetBefore,
      };
      logger.log(
        `[IMPORT_DRY_RUN] ${entry.table}: exportRows=${rows.length}, targetRows=${targetBefore}, checksum=OK`,
      );
    }
  }

  // Phase 2: Verify all 54 Auth user UUIDs exist on target before allowing profiles import
  const exportedProfiles = verifiedData.get('profiles') ?? [];
  const authCheck = await verifyTargetAuthUsers(
    exportedProfiles,
    manifest.auth.expectedUserCount,
    { targetUrl: normalizedUrl, targetKey: trimmedKey, fetchImpl },
  );
  report.authVerification = authCheck;
  logger.log(
    `[IMPORT_AUTH_OK] targetAuthUsers=${authCheck.targetAuthUserCount}, matchedProfileUuids=${authCheck.matchedProfiles}`,
  );

  if (dryRun) {
    report.completedAt = new Date().toISOString();
    return report;
  }

  // Phase 3: FK-ordered import
  for (const entry of manifest.approvedTablesInDependencyOrder) {
    if (resume && report.tables[entry.table]?.status === 'imported') {
      logger.log(`[IMPORT_SKIP_RESUME] ${entry.table} (rows=${report.tables[entry.table].imported})`);
      continue;
    }

    const rows = verifiedData.get(entry.table);
    let imported = 0;
    const tableErrors = [];

    for (let i = 0; i < rows.length; i += batchSize) {
      const batch = rows.slice(i, i + batchSize);
      const res = await upsertBatchWithRetry(entry.table, entry.onConflict, batch, {
        targetUrl: normalizedUrl,
        headers,
        fetchImpl,
      });
      if (res.ok) {
        imported += batch.length;
        continue;
      }

      for (const row of batch) {
        const single = await upsertBatchWithRetry(entry.table, entry.onConflict, [row], {
          targetUrl: normalizedUrl,
          headers,
          fetchImpl,
          attempts: 2,
        });
        if (single.ok) {
          imported += 1;
        } else {
          const recErr = {
            table: entry.table,
            keyPreview: sanitizeRowKey(row, entry.primaryKey),
            error: single.error,
          };
          tableErrors.push(recErr);
          report.errors.push(recErr);
          logger.error(`[IMPORT_ROW_FAIL] ${entry.table} (${recErr.keyPreview}): ${single.error}`);
        }
      }
    }

    const targetAfter = await getTargetCount(entry.table, {
      targetUrl: normalizedUrl,
      targetKey: trimmedKey,
      fetchImpl,
    });
    report.tables[entry.table] = {
      status: tableErrors.length === 0 ? 'imported' : 'partial_failure',
      exported: rows.length,
      imported,
      failed: tableErrors.length,
      targetCountAfter: targetAfter,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(checkpointPath, JSON.stringify(report, null, 2), 'utf8');

    logger.log(
      `[IMPORT_${tableErrors.length === 0 ? 'OK' : 'WARN'}] ${entry.table}: imported=${imported}/${rows.length}, targetCount=${targetAfter}`,
    );

    if (tableErrors.length > 0) {
      throw new Error(`Halting after ${tableErrors.length} failure(s) in ${entry.table}`);
    }
  }

  report.completedAt = new Date().toISOString();
  fs.writeFileSync(checkpointPath, JSON.stringify(report, null, 2), 'utf8');
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = JSON.parse(fs.readFileSync(defaultManifestPath, 'utf8'));
  const exportDir = path.resolve(
    process.env.MIGRATION_EXPORT_DIR || path.join(__dirname, '.migration-export'),
  );
  const batchSize = Math.max(1, Math.min(500, Number(process.env.BATCH_SIZE || 100)));
  const dryRun = process.argv.includes('--dry-run');
  const resume = process.argv.includes('--resume');

  runImport({
    manifest,
    targetUrl: process.env.TARGET_SUPABASE_URL,
    targetKey: process.env.TARGET_SUPABASE_SERVICE_ROLE_KEY,
    exportDir,
    batchSize,
    dryRun,
    resume,
  })
    .then((report) => {
      console.log(`[IMPORT_COMPLETE] dryRun=${dryRun}, errors=${report.errors.length}`);
    })
    .catch((err) => {
      console.error('[IMPORT_FATAL]', err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}
