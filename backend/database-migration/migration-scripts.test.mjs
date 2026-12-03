import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  buildOrderParam,
  parseContentRangeCount,
  exportTable,
  runExport,
} from './04_reference_data_export.mjs';
import {
  validateSystemConfigurationRows,
  verifyExportChecksum,
  getTargetCount,
  runImport,
} from './05_reference_data_import.mjs';

const silentLogger = { log: () => {}, warn: () => {}, error: () => {} };

function makeResponse({ ok = true, status = 200, headers = {}, jsonData = null, textData = '' }) {
  const map = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    ok,
    status,
    headers: { get: (k) => map.get(k.toLowerCase()) ?? null },
    json: async () => jsonData,
    text: async () => textData,
  };
}

function makeTempExportFixture(tablesData, { tamperTable = null, dropChecksumFor = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bw-mig-test-'));
  const summary = { tables: {} };
  for (const [table, rows] of Object.entries(tablesData)) {
    const serialized = JSON.stringify(rows, null, 2);
    const sha256 = crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');
    fs.writeFileSync(
      path.join(dir, `${table}.json`),
      tamperTable === table ? serialized + '\n ' : serialized,
      'utf8',
    );
    summary.tables[table] = {
      status: 'exported',
      count: rows.length,
      ...(dropChecksumFor === table ? {} : { sha256 }),
    };
  }
  fs.writeFileSync(path.join(dir, '_export_summary.json'), JSON.stringify(summary, null, 2), 'utf8');
  return dir;
}

const miniManifest = {
  sourceProjectRef: 'snvfpzjovkjjdslgmwjy',
  targetProjectRef: 'ifnunfozygojtuiscrmd',
  auth: { expectedUserCount: 2 },
  approvedTablesInDependencyOrder: [
    {
      table: 'profiles',
      primaryKey: ['id'],
      onConflict: 'id',
      expectedSourceCount: 2,
      columns: ['id', 'is_active'],
    },
    {
      table: 'system_configurations',
      primaryKey: ['config_key'],
      onConflict: 'config_key',
      expectedSourceCount: 1,
      filter: 'is_secret=eq.false',
      columns: ['config_key', 'config_value', 'is_secret'],
    },
  ],
};

test('P1-1: buildOrderParam includes all composite PK columns deterministically', () => {
  assert.equal(buildOrderParam(['role_id', 'permission_id']), 'role_id.asc,permission_id.asc');
  assert.equal(buildOrderParam(['from_status', 'to_status']), 'from_status.asc,to_status.asc');
});

test('P1-1: exportTable paginates composite-PK table without skips or duplicates', async () => {
  const allRows = [
    { from_status: 'a', to_status: 'b' },
    { from_status: 'a', to_status: 'c' },
    { from_status: 'b', to_status: 'c' },
  ];
  const seenUrls = [];
  const fetchImpl = async (url) => {
    seenUrls.push(url);
    const u = new URL(url);
    const offset = Number(u.searchParams.get('offset'));
    const limit = Number(u.searchParams.get('limit'));
    return makeResponse({ jsonData: allRows.slice(offset, offset + limit) });
  };

  const exported = await exportTable(
    {
      table: 'order_status_transitions',
      columns: ['from_status', 'to_status'],
      primaryKey: ['from_status', 'to_status'],
    },
    {
      sourceUrl: 'https://snvfpzjovkjjdslgmwjy.supabase.co',
      headers: {},
      batchSize: 2,
      fetchImpl,
    },
  );

  assert.deepEqual(exported, allRows);
  assert.ok(seenUrls[0].includes('order=from_status.asc%2Cto_status.asc'));
});

test('P0-3: export dry-run succeeds on exact count and fails on count mismatch, missing header, HTTP 401, HTTP 500', async () => {
  // 1. Exact count -> 0 failures
  const okReport = await runExport({
    manifest: miniManifest,
    sourceUrl: 'https://snvfpzjovkjjdslgmwjy.supabase.co',
    sourceKey: 'fake-key',
    exportDir: os.tmpdir(),
    dryRun: true,
    logger: silentLogger,
    fetchImpl: async (url) => {
      if (url.includes('/profiles')) return makeResponse({ headers: { 'content-range': '0-0/2' } });
      return makeResponse({ headers: { 'content-range': '0-0/1' } });
    },
  });
  assert.equal(okReport.failures.length, 0);

  // 2. Count mismatch -> failure recorded
  const mismatchReport = await runExport({
    manifest: miniManifest,
    sourceUrl: 'https://snvfpzjovkjjdslgmwjy.supabase.co',
    sourceKey: 'fake-key',
    exportDir: os.tmpdir(),
    dryRun: true,
    logger: silentLogger,
    fetchImpl: async (url) => {
      if (url.includes('/profiles')) return makeResponse({ headers: { 'content-range': '0-0/99' } });
      return makeResponse({ headers: { 'content-range': '0-0/1' } });
    },
  });
  assert.equal(mismatchReport.failures.length, 1);
  assert.match(mismatchReport.failures[0].error, /Row count mismatch/);

  // 3. Missing content-range -> failure recorded
  assert.throws(() => parseContentRangeCount(null, 'profiles'), /Missing or invalid content-range/);

  // 4. HTTP 401 -> failure recorded
  const unauthReport = await runExport({
    manifest: miniManifest,
    sourceUrl: 'https://snvfpzjovkjjdslgmwjy.supabase.co',
    sourceKey: 'fake-key',
    exportDir: os.tmpdir(),
    dryRun: true,
    logger: silentLogger,
    fetchImpl: async () => makeResponse({ ok: false, status: 401, textData: 'Unauthorized' }),
  });
  assert.equal(unauthReport.failures.length, 2);
  assert.match(unauthReport.failures[0].error, /HTTP 401/);

  // 5. HTTP 500 -> retried and recorded as failure
  let calls = 0;
  const err500Report = await runExport({
    manifest: { ...miniManifest, approvedTablesInDependencyOrder: [miniManifest.approvedTablesInDependencyOrder[0]] },
    sourceUrl: 'https://snvfpzjovkjjdslgmwjy.supabase.co',
    sourceKey: 'fake-key',
    exportDir: os.tmpdir(),
    dryRun: true,
    logger: silentLogger,
    fetchImpl: async () => {
      calls += 1;
      return makeResponse({ ok: false, status: 500, textData: 'Internal Error' });
    },
  });
  assert.equal(calls, 3);
  assert.equal(err500Report.failures.length, 1);
  assert.match(err500Report.failures[0].error, /HTTP 500/);
});

test('P0-4: getTargetCount fails explicitly on HTTP 404/401 or missing content-range', async () => {
  await assert.rejects(
    () =>
      getTargetCount('profiles', {
        targetUrl: 'https://ifnunfozygojtuiscrmd.supabase.co',
        targetKey: 'fake',
        fetchImpl: async () => makeResponse({ ok: false, status: 404, textData: 'Not Found' }),
      }),
    /HTTP 404/,
  );
  await assert.rejects(
    () =>
      getTargetCount('profiles', {
        targetUrl: 'https://ifnunfozygojtuiscrmd.supabase.co',
        targetKey: 'fake',
        fetchImpl: async () => makeResponse({ ok: true, status: 200, headers: {} }),
      }),
    /Missing or invalid content-range/,
  );
});

test('P0-4: validateSystemConfigurationRows rejects secret or invalid is_secret rows', () => {
  assert.throws(
    () => validateSystemConfigurationRows([{ config_key: 'k', is_secret: true }]),
    /Refusing to import secret/,
  );
  assert.throws(
    () => validateSystemConfigurationRows([{ config_key: 'k' }]),
    /missing or non-boolean is_secret/,
  );
  assert.doesNotThrow(() =>
    validateSystemConfigurationRows([{ config_key: 'claim_period_days', is_secret: false }]),
  );
});

test('P2-1: verifyExportChecksum rejects missing checksum and checksum mismatch', () => {
  const rows = {
    profiles: [
      { id: '00000000-0000-0000-0000-000000000001', is_active: true },
      { id: '00000000-0000-0000-0000-000000000002', is_active: true },
    ],
  };
  const missingCsDir = makeTempExportFixture(rows, { dropChecksumFor: 'profiles' });
  const tamperedDir = makeTempExportFixture(rows, { tamperTable: 'profiles' });
  try {
    const s1 = JSON.parse(fs.readFileSync(path.join(missingCsDir, '_export_summary.json'), 'utf8'));
    assert.throws(
      () =>
        verifyExportChecksum(
          miniManifest.approvedTablesInDependencyOrder[0],
          missingCsDir,
          s1,
          new Set(['profiles']),
        ),
      /Missing or invalid SHA-256 checksum/,
    );

    const s2 = JSON.parse(fs.readFileSync(path.join(tamperedDir, '_export_summary.json'), 'utf8'));
    assert.throws(
      () =>
        verifyExportChecksum(
          miniManifest.approvedTablesInDependencyOrder[0],
          tamperedDir,
          s2,
          new Set(['profiles']),
        ),
      /SHA-256 checksum mismatch/,
    );
  } finally {
    fs.rmSync(missingCsDir, { recursive: true, force: true });
    fs.rmSync(tamperedDir, { recursive: true, force: true });
  }
});

test('P0-4: import dry-run rejects non-empty target tables and missing Auth user UUIDs, and passes when valid', async () => {
  const dir = makeTempExportFixture({
    profiles: [
      { id: '00000000-0000-0000-0000-000000000001', is_active: true },
      { id: '00000000-0000-0000-0000-000000000002', is_active: true },
    ],
    system_configurations: [
      { config_key: 'claim_period_days', config_value: 2, is_secret: false },
    ],
  });

  try {
    // Non-empty target table -> must abort
    await assert.rejects(
      () =>
        runImport({
          manifest: miniManifest,
          targetUrl: 'https://ifnunfozygojtuiscrmd.supabase.co',
          targetKey: 'fake',
          exportDir: dir,
          dryRun: true,
          logger: silentLogger,
          fetchImpl: async (url) => {
            if (url.includes('/rest/v1/profiles')) {
              return makeResponse({ headers: { 'content-range': '0-0/3' } });
            }
            return makeResponse({ headers: { 'content-range': '*/0' } });
          },
        }),
      /is not empty/,
    );

    // Missing Auth UUID -> must abort
    await assert.rejects(
      () =>
        runImport({
          manifest: miniManifest,
          targetUrl: 'https://ifnunfozygojtuiscrmd.supabase.co',
          targetKey: 'fake',
          exportDir: dir,
          dryRun: true,
          logger: silentLogger,
          fetchImpl: async (url) => {
            if (url.includes('/auth/v1/admin/users')) {
              return makeResponse({
                jsonData: {
                  users: [
                    { id: '00000000-0000-0000-0000-000000000001' },
                    { id: '99999999-9999-9999-9999-999999999999' },
                  ],
                },
              });
            }
            return makeResponse({ headers: { 'content-range': '*/0' } });
          },
        }),
      /Target Auth UUID mismatch: 1 exported profile UUID/,
    );

    // All valid -> dry-run succeeds
    const ok = await runImport({
      manifest: miniManifest,
      targetUrl: 'https://ifnunfozygojtuiscrmd.supabase.co',
      targetKey: 'fake',
      exportDir: dir,
      dryRun: true,
      logger: silentLogger,
      fetchImpl: async (url) => {
        if (url.includes('/auth/v1/admin/users')) {
          return makeResponse({
            jsonData: {
              users: [
                { id: '00000000-0000-0000-0000-000000000001' },
                { id: '00000000-0000-0000-0000-000000000002' },
              ],
            },
          });
        }
        return makeResponse({ headers: { 'content-range': '*/0' } });
      },
    });
    assert.equal(ok.authVerification.matchedProfiles, 2);
    assert.equal(ok.tables.profiles.status, 'dry_run_ok');
    assert.equal(ok.tables.system_configurations.status, 'dry_run_ok');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
