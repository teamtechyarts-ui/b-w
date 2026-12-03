# Bright & White — 09: Controlled Production Migration Runbook

- **Source**: `snvfpzjovkjjdslgmwjy`
- **Target**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Rule**: Execute one stage at a time. Do not proceed past a STOP gate if any check fails.

---

## Stage 1 — Preflight Audits (Read-Only)

1. Run `01_source_preflight.sql` (and `backend/database/audits/phase_3a_1_source_audit.sql`) in **SOURCE** (`snvfpzjovkjjdslgmwjy`) SQL Editor.
2. Run `02_target_preflight.sql` (and `backend/database/audits/phase_3a_1_target_audit.sql`) in **TARGET** (`ifnunfozygojtuiscrmd`) SQL Editor.
3. **GO/NO-GO Gate 1**:
   - Confirm target has `0` conflicting public tables and `0` existing Auth users/identities.
   - Confirm `postgis` and `pgcrypto` are available on target.
   - Confirm `auth.users` and `auth.identities` column/constraint compatibility between source and target.

---

## Stage 2 — Target Schema Provisioning

1. Export full live `public` schema from source (`pg_dump --schema-only --no-owner --no-privileges --schema=public "<SOURCE_PG_URL>" > .migration-export/source_public_schema.sql`).
2. Review and apply `.migration-export/source_public_schema.sql` to **TARGET** (`ifnunfozygojtuiscrmd`).
3. Apply `03_target_schema.sql` to **TARGET** (`ifnunfozygojtuiscrmd`) to guarantee extensions, live approved columns, `notifications.processing_started_at`, `worker_leases`, and the 42702-fixed `acquire_or_renew_worker_lease` RPC + `service_role`-only grants.

---

## Stage 3 — Auth Migration (54 Accounts)

1. Follow `06_auth_migration_plan.md` (Preferred: Direct PostgreSQL `auth.users` + `auth.identities` with `on_auth_user_created` trigger paused/deferred until after Stage 5).
2. **GO/NO-GO Gate 2**: Confirm `SELECT COUNT(*) FROM auth.users` = `54` on target and `auth.identities` count matches source.

---

## Stage 4 — Export Approved Reference & Runtime-Config Data (Read-Only on Source)

Set environment variables in your shell (never commit them):
```powershell
$env:SOURCE_SUPABASE_URL = "https://snvfpzjovkjjdslgmwjy.supabase.co"
$env:SOURCE_SUPABASE_SERVICE_ROLE_KEY = "<SOURCE_SERVICE_ROLE_KEY>"
node backend/database-migration/04_reference_data_export.mjs
```
- Verify `.migration-export/_export_summary.json` shows `0` failures and exact expected counts for all 18 tables in `migration-manifest.json`.
- If interrupted, re-run with `--resume`.

---

## Stage 5 — Import Approved Data into Target (Dry-Run First)

```powershell
$env:TARGET_SUPABASE_URL = "https://ifnunfozygojtuiscrmd.supabase.co"
$env:TARGET_SUPABASE_SERVICE_ROLE_KEY = "<TARGET_SERVICE_ROLE_KEY>"

# 1. Dry-run first (no writes)
node backend/database-migration/05_reference_data_import.mjs --dry-run

# 2. Live import into target (FK-ordered, idempotent upserts)
node backend/database-migration/05_reference_data_import.mjs
```
- Re-attach / enable `on_auth_user_created` (`public.handle_new_user`) trigger on `auth.users` on target immediately after `profiles` import succeeds.
- If interrupted, re-run with `--resume`.

---

## Stage 6 — Storage Bucket Setup (Private Only)

```powershell
# 1. Dry-run first
node backend/database-migration/07_storage_migration.mjs --dry-run

# 2. Create all 6 private buckets (copies 0 excluded objects)
node backend/database-migration/07_storage_migration.mjs
```
- Apply Storage RLS policies exported from source to target.

---

## Stage 7 — Post-Migration Verification (Read-Only on Target)

1. Run `08_post_migration_verification.sql` in **TARGET** (`ifnunfozygojtuiscrmd`) SQL Editor.
2. Confirm:
   - All 18 approved/config table counts match source 1:1.
   - All excluded operational tables (`customers`, `orders`, `notifications`, etc.) have `0` rows.
   - `auth_without_profile = 0` and `orphan_profiles = 0`.
   - `acquire_or_renew_worker_lease` has `has_42702_fix = true`, `public_exec = false`, `anon_exec = false`, `authenticated_exec = false`, `service_role_exec = true`.
3. Test backend against target in a local/staging instance (`GET /v1/health/ready` → `checks.supabase: true`, admin login, driver login, catalogue load, and 1 lease acquisition check) **before** updating Hostinger environment variables.

---

## Rollback Strategy

- Source project `snvfpzjovkjjdslgmwjy` is **never modified** during Stages 1–7.
- If any check fails before production cutover, leave Hostinger and mobile pointed at `snvfpzjovkjjdslgmwjy` — zero production impact.
- If cutover has already occurred and an issue appears, switch Hostinger `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` back to `snvfpzjovkjjdslgmwjy` and restart Hostinger.
- Securely delete `.migration-export/` from disk once migration is complete and verified.
