# Bright & White — Database Migration Execution Package (`backend/database-migration/`)

Safe, repeatable migration package for migrating approved Bright & White data from source Supabase (`snvfpzjovkjjdslgmwjy`) to target Supabase (`ifnunfozygojtuiscrmd`).

## Package Contents

| File | Purpose | Mode |
|---|---|---|
| `migration-manifest.json` | Authoritative table list, live-verified columns, PK/conflict keys, FK order, and bucket rules | Config |
| `01_source_preflight.sql` | Pre-export source verification (counts, Auth parity, 42702 fix, extensions) | Read-only SQL |
| `02_target_preflight.sql` | Pre-import target verification (safe on empty or non-empty target) | Read-only SQL |
| `03_target_schema.sql` | Idempotent core DDL + extensions + notification-worker lease RPCs (42702-fixed) | Target DDL |
| `04_reference_data_export.mjs` | Batched, retryable, resumable JSON exporter for approved tables | Read-only on source |
| `05_reference_data_import.mjs` | FK-ordered, idempotent, batched upserter with `--dry-run` and `--resume` | Target writes only |
| `06_auth_migration_plan.md` | Direct-PG vs. Admin-API Auth migration plan for all 54 accounts | Procedure |
| `07_storage_migration.mjs` | Recreates private buckets (`public=false`) and copies only manifest-approved objects | Target storage |
| `08_post_migration_verification.sql` | Post-import counts, FK parity, empty-excluded-tables, and lease RPC check | Read-only SQL |
| `09_migration_runbook.md` | Stage-by-stage operator runbook with GO/NO-GO gates and rollback | Runbook |
| `PHASE_3A_3_MIGRATION_READINESS_REPORT.md` | Full Phase 3A.3 readiness report and complete backend dependency matrix | Report |

## Safety Guards Built Into Scripts

- Environment variables only (`SOURCE_SUPABASE_URL`, `SOURCE_SUPABASE_SERVICE_ROLE_KEY`, `TARGET_SUPABASE_URL`, `TARGET_SUPABASE_SERVICE_ROLE_KEY`).
- `05_reference_data_import.mjs` and `07_storage_migration.mjs` abort immediately if `TARGET_SUPABASE_URL` points to `snvfpzjovkjjdslgmwjy`.
- Never commits exported JSON or Auth dumps (store `.migration-export/` outside Git and delete after verification).
