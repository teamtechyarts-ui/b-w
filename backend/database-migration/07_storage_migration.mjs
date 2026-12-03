#!/usr/bin/env node
/**
 * Bright & White — 07_storage_migration.mjs
 *
 * Recreates required PRIVATE storage buckets (never makes private buckets public)
 * and copies ONLY objects from buckets explicitly marked copyObjects=true in
 * migration-manifest.json (currently only driver-documents, which has 0 objects).
 *
 * Required environment variables:
 *   SOURCE_SUPABASE_URL
 *   SOURCE_SUPABASE_SERVICE_ROLE_KEY
 *   TARGET_SUPABASE_URL
 *   TARGET_SUPABASE_SERVICE_ROLE_KEY
 *
 * Flags:
 *   --dry-run   Inspect buckets and object counts without creating or uploading anything.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'migration-manifest.json'), 'utf8'),
);

const SOURCE_URL = process.env.SOURCE_SUPABASE_URL?.trim().replace(/\/$/, '');
const SOURCE_KEY = process.env.SOURCE_SUPABASE_SERVICE_ROLE_KEY?.trim();
const TARGET_URL = process.env.TARGET_SUPABASE_URL?.trim().replace(/\/$/, '');
const TARGET_KEY = process.env.TARGET_SUPABASE_SERVICE_ROLE_KEY?.trim();
const DRY_RUN = process.argv.includes('--dry-run');

if (!SOURCE_URL || !SOURCE_KEY || !TARGET_URL || !TARGET_KEY) {
  console.error(
    '[STORAGE_ERROR] Missing SOURCE_SUPABASE_URL, SOURCE_SUPABASE_SERVICE_ROLE_KEY, TARGET_SUPABASE_URL, or TARGET_SUPABASE_SERVICE_ROLE_KEY.',
  );
  process.exit(1);
}

if (TARGET_URL.includes(manifest.sourceProjectRef)) {
  console.error('[STORAGE_SAFETY_ABORT] TARGET_SUPABASE_URL points to SOURCE project.');
  process.exit(1);
}

const srcHeaders = { apikey: SOURCE_KEY, Authorization: `Bearer ${SOURCE_KEY}` };
const tgtHeaders = { apikey: TARGET_KEY, Authorization: `Bearer ${TARGET_KEY}` };

async function listTargetBuckets() {
  const res = await fetch(`${TARGET_URL}/storage/v1/bucket`, { headers: tgtHeaders });
  if (!res.ok) throw new Error(`Target bucket list failed: HTTP ${res.status}`);
  return res.json();
}

async function ensurePrivateBucket(bucketName, existingSet) {
  if (existingSet.has(bucketName)) {
    console.log(`[STORAGE_BUCKET_EXISTS] ${bucketName} (private)`);
    return;
  }
  if (DRY_RUN) {
    console.log(`[STORAGE_DRY_RUN] Would create private bucket: ${bucketName}`);
    return;
  }
  const res = await fetch(`${TARGET_URL}/storage/v1/bucket`, {
    method: 'POST',
    headers: { ...tgtHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: bucketName, name: bucketName, public: false }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Failed creating private bucket ${bucketName}: HTTP ${res.status} ${txt.slice(0, 160)}`);
  }
  console.log(`[STORAGE_BUCKET_CREATED] ${bucketName} (public=false)`);
}

async function listObjectsRecursive(baseUrl, headers, bucketName, prefix = '') {
  const files = [];
  let offset = 0;
  while (true) {
    const res = await fetch(`${baseUrl}/storage/v1/object/list/${encodeURIComponent(bucketName)}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 100, offset }),
    });
    if (!res.ok) throw new Error(`List failed on ${bucketName}: HTTP ${res.status}`);
    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) break;
    for (const item of items) {
      const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) {
        const nested = await listObjectsRecursive(baseUrl, headers, bucketName, fullPath);
        files.push(...nested);
      } else {
        files.push({ path: fullPath, size: Number(item.metadata?.size ?? 0), contentType: item.metadata?.mimetype || 'application/octet-stream' });
      }
    }
    if (items.length < 100) break;
    offset += 100;
  }
  return files;
}

async function copyObjectWithRetry(bucketName, obj, attempts = 3) {
  let lastError;
  for (let i = 1; i <= attempts; i++) {
    try {
      const dl = await fetch(
        `${SOURCE_URL}/storage/v1/object/${encodeURIComponent(bucketName)}/${obj.path.split('/').map(encodeURIComponent).join('/')}`,
        { headers: srcHeaders },
      );
      if (!dl.ok) throw new Error(`Download failed: HTTP ${dl.status}`);
      const buf = Buffer.from(await dl.arrayBuffer());
      const up = await fetch(
        `${TARGET_URL}/storage/v1/object/${encodeURIComponent(bucketName)}/${obj.path.split('/').map(encodeURIComponent).join('/')}`,
        {
          method: 'POST',
          headers: {
            ...tgtHeaders,
            'Content-Type': obj.contentType,
            'x-upsert': 'true',
          },
          body: buf,
        },
      );
      if (!up.ok) throw new Error(`Upload failed: HTTP ${up.status}`);
      return buf.byteLength;
    } catch (err) {
      lastError = err;
      if (i < attempts) await new Promise((r) => setTimeout(r, 500 * i));
    }
  }
  throw lastError;
}

async function main() {
  const existingTarget = await listTargetBuckets();
  const existingSet = new Set(existingTarget.map((b) => b.name));

  for (const bucket of manifest.storageBuckets) {
    if (bucket.public !== false) {
      throw new Error(`Safety violation: bucket ${bucket.name} must remain private (public=false).`);
    }
    await ensurePrivateBucket(bucket.name, existingSet);

    if (!bucket.copyObjects) {
      console.log(`[STORAGE_SKIP_OBJECTS] ${bucket.name} (${bucket.reason})`);
      continue;
    }

    const objects = await listObjectsRecursive(SOURCE_URL, srcHeaders, bucket.name);
    let copied = 0;
    let totalBytes = 0;
    for (const obj of objects) {
      if (DRY_RUN) {
        copied += 1;
        totalBytes += obj.size;
      } else {
        const bytes = await copyObjectWithRetry(bucket.name, obj);
        copied += 1;
        totalBytes += bytes;
      }
    }
    console.log(
      `[STORAGE_${DRY_RUN ? 'DRY_RUN' : 'COPIED'}] ${bucket.name}: objects=${copied}, totalBytes=${totalBytes}`,
    );
  }
  console.log('[STORAGE_MIGRATION_COMPLETE]');
}

main().catch((err) => {
  console.error('[STORAGE_FATAL]', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
