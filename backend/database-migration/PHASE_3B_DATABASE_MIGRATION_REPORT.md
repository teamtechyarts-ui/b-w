# Bright & White — Phase 3B Database Table & Data Migration Report

- **Source Project**: `snvfpzjovkjjdslgmwjy` (`https://snvfpzjovkjjdslgmwjy.supabase.co`)
- **Target Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Overall Migration Decision**: **`BLOCKED`** — All Phase 3B migration-script defects (`P0-3`, `P0-4`, `P1-1`, `P1-2`, `P2-1`, `P3-1`) have been remediated and verified via static checks, offline unit tests (7/7 pass), and live read-only source export dry-run (18/18 tables, 569 rows, exit `0`). However, **`P0-1`** (full live 94-table / 316-RPC `pg_dump --schema-only` schema parity baseline) and **`P0-2`** (manual execution of `02_target_preflight.sql` on `ifnunfozygojtuiscrmd`, Auth schema/identities parity, and target service-role credentials for live import dry-run) remain unresolved. **No database was modified and no live data import was executed.**

---

## 1. Phase 3B Script Remediation Summary

| Defect ID | Severity | Status | File(s) Modified | Summary of Fix |
|---|---|---|---|---|
| **P0-3** | P0 | **FIXED** | `backend/database-migration/04_reference_data_export.mjs` | Missing or unparseable `content-range` throws a hard error; count mismatch vs `expectedSourceCount` is recorded in `report.failures` and exits with code `1`. Preserved retry logic and read-only `HEAD` dry-run. |
| **P1-1** | P1 | **FIXED** | `backend/database-migration/04_reference_data_export.mjs` | Deterministic composite-PK pagination orders by **all** primary-key columns (`role_id.asc,permission_id.asc`, `profile_id.asc,role_id.asc`, `from_status.asc,to_status.asc`). |
| **P0-4** | P0 | **FIXED** | `backend/database-migration/05_reference_data_import.mjs` | Strict HTTP status and `content-range` parsing in `getTargetCount()`; both `--dry-run` and live import fail on missing/unqueryable/non-empty target tables, missing target `auth.users` or missing exported `profile.id` UUIDs in target `auth.users`, and any `system_configurations` row where `is_secret !== false` or non-boolean; uses `Prefer: resolution=ignore-duplicates,return=minimal` so existing target rows are never silently overwritten. |
| **P2-1** | P2 | **FIXED** | `backend/database-migration/05_reference_data_import.mjs` | Verifies SHA-256 checksums and row counts of every exported JSON file against `_export_summary.json` and `migration-manifest.json` before importing; aborts with exit code `1` on missing summary, missing checksum, missing file, or mismatch. |
| **P1-2** | P1 | **FIXED** | `backend/database-migration/02_target_preflight.sql` | Expanded to 9 strictly read-only sections (`SECTION 01`–`SECTION 09`) covering public tables/views, public columns, extensions, functions/signatures, triggers, RLS policies, Auth counts/migrations, Auth columns, and safe Storage schema inspection (aligned with `phase_3a_1_target_audit.sql`). |
| **P3-1** | P3 | **FIXED** | `backend/.gitignore` | Added ignore rules for `.migration-export/`, `database-migration/.migration-export/`, `database-migration/auth_data.sql`, and `database-migration/source_public_schema.sql`. |
| **Tests** | — | **ADDED** | `backend/database-migration/migration-scripts.test.mjs` | Added 7 offline `node:test` unit tests with mocked `fetch` covering composite PK ordering/pagination, export dry-run success/failure paths, strict `getTargetCount`, `system_configurations` secret rejection, SHA-256 checksum verification, and import dry-run empty-target and Auth UUID gates. |

---

## 2. Verification & Test Results

| Check / Command | Scope | Result | Exit Code |
|---|---|---|---|
| `node --check backend/database-migration/04_reference_data_export.mjs` | Syntax check | PASS | `0` |
| `node --check backend/database-migration/05_reference_data_import.mjs` | Syntax check | PASS | `0` |
| `node --check backend/database-migration/07_storage_migration.mjs` | Syntax check | PASS | `0` |
| `node --check backend/database-migration/migration-scripts.test.mjs` | Syntax check | PASS | `0` |
| `node --test backend/database-migration/migration-scripts.test.mjs` | Offline unit tests (7 tests, mocked HTTP) | PASS (7/7) | `0` |
| JSON parse of `backend/database-migration/migration-manifest.json` | Manifest validity | PASS (`manifest_json=OK`) | `0` |
| Static read-only SQL check on `backend/database-migration/02_target_preflight.sql` | 9 statements, 0 non-SELECT, 0 mutating keywords, no `has_function_privilege('public', ...)` | PASS (`stmts: 9, nonSel: 0, mut: false, pubBug: false`) | `0` |
| `git check-ignore -v` on `.migration-export/profiles.json`, `auth_data.sql`, `source_public_schema.sql` | `.gitignore` coverage | PASS (lines 53–55 of `backend/.gitignore`) | `0` |
| `node backend/database-migration/04_reference_data_export.mjs --dry-run` (against `snvfpzjovkjjdslgmwjy`) | Live read-only `HEAD` count check | PASS (18/18 tables, 569 rows, `is_secret=eq.false`) | `0` |
| `node backend/database-migration/05_reference_data_import.mjs --dry-run` (against `ifnunfozygojtuiscrmd`) | Live read-only target import check | **NOT RUN (BLOCKED)** — `TARGET_SUPABASE_SERVICE_ROLE_KEY` not available in workspace | N/A |

---

## 3. Schema Migration Readiness

- **Status**: **BLOCKED (`P0-1`) — Partial subset script only**
- **[03_target_schema.sql](file:///D:/techyArts/B-W/backend/database-migration/03_target_schema.sql)** provisions the 18 approved/config public tables, core indexes, RBAC helper functions, `handle_new_user()`, and 42702-fixed `worker_leases` RPCs without modifying `auth.*` or `storage.*`.
- **Remaining Blocker (`P0-1`)**: The live source project (`snvfpzjovkjjdslgmwjy`) contains **94 public tables/views** and **316 public RPC functions** (49 invoked directly by the NestJS backend). `03_target_schema.sql` alone does not achieve full schema parity for empty operational tables, views, triggers, constraints, RLS policies, and backend RPCs. A full live `pg_dump --schema-only --schema=public` baseline from `snvfpzjovkjjdslgmwjy` (excluding operational data) must be captured, audited, and applied to `ifnunfozygojtuiscrmd` before production cutover.

---

## 4. Per-Table Source Counts, Target Counts & Verification Status

| # | Table | Filter / Scope | Source Count (Live Dry-Run) | Target Count | Post-Import Status |
|---:|---|---|---:|---:|---|
| 0 | `auth.users` | All 54 Auth accounts | **54** | *Not yet audited* | **NOT VERIFIED** |
| 1 | `public.roles` | Full table | **5** | *Not yet audited* | **NOT VERIFIED** |
| 2 | `public.permissions` | Full table | **8** | *Not yet audited* | **NOT VERIFIED** |
| 3 | `public.role_permissions` | Full table | **0** | *Not yet audited* | **NOT VERIFIED** |
| 4 | `public.profiles` | Full table (depends on `auth.users`) | **54** | *Not yet audited* | **NOT VERIFIED** |
| 5 | `public.profile_roles` | Full table | **24** | *Not yet audited* | **NOT VERIFIED** |
| 6 | `public.facilities` | Full table (`postgis` required) | **1** | *Not yet audited* | **NOT VERIFIED** |
| 7 | `public.facility_employees` | Full table | **1** | *Not yet audited* | **NOT VERIFIED** |
| 8 | `public.drivers` | Full table | **5** | *Not yet audited* | **NOT VERIFIED** |
| 9 | `public.service_categories` | Full table (includes `deleted_at`) | **14** | *Not yet audited* | **NOT VERIFIED** |
| 10 | `public.services` | Full table (includes `deleted_at`, 1 soft-deleted) | **137** | *Not yet audited* | **NOT VERIFIED** |
| 11 | `public.service_prices` | Full table (266 global, 0 facility-specific) | **266** | *Not yet audited* | **NOT VERIFIED** |
| 12 | `public.packages` | Full table | **0** | *Not yet audited* | **NOT VERIFIED** |
| 13 | `public.package_services` | Full table | **0** | *Not yet audited* | **NOT VERIFIED** |
| 14 | `public.package_service_limits` | Full table | **0** | *Not yet audited* | **NOT VERIFIED** |
| 15 | `public.checkout_pricing_policies` | Full table | **3** | *Not yet audited* | **NOT VERIFIED** |
| 16 | `public.order_status_transitions` | Full table | **44** | *Not yet audited* | **NOT VERIFIED** |
| 17 | `public.app_version_configs` | Full table | **2** | *Not yet audited* | **NOT VERIFIED** |
| 18 | `public.system_configurations` | `is_secret = false` only | **5** | *Not yet audited* | **NOT VERIFIED** |
| | **Total Public Rows** | **18 tables** | **569** | *Pending* | **NOT VERIFIED** |

---

## 5. Remaining Blockers (Why Decision Remains `BLOCKED`)

1. **`P0-1` — Full Schema Parity Baseline Missing**: A live `pg_dump --schema-only --schema=public` from `snvfpzjovkjjdslgmwjy` has not yet been captured and verified against all 94 public tables/views, 316 RPC functions, triggers, indexes, constraints, enums, RLS policies, and function grants.
2. **`P0-2` — Target Preflight & Auth Schema Parity Not Yet Executed**: `backend/database-migration/02_target_preflight.sql` (and `phase_3a_1_target_audit.sql`) must be manually executed in the `ifnunfozygojtuiscrmd` SQL Editor to confirm 0 conflicting public tables/rows, `postgis`/`pgcrypto` availability, and `auth.users` / `auth.identities` schema compatibility.
3. **Target Credentials & Live Import Dry-Run Pending**: `TARGET_SUPABASE_SERVICE_ROLE_KEY` is not set in this workspace, so `05_reference_data_import.mjs --dry-run` could not be run live against `ifnunfozygojtuiscrmd`.
4. **Auth Prerequisite**: All 54 `auth.users` (+ `auth.identities`) must be migrated into `ifnunfozygojtuiscrmd` before `public.profiles` can be imported (`profiles_id_fkey`). `05_reference_data_import.mjs` now hard-fails if any exported `profile.id` is missing from target `auth.users`.

---

## 6. Exact Manual Execution Sequence (Once Blockers Are Resolved)

1. **Target Preflight (Read-Only)**: Run `backend/database-migration/02_target_preflight.sql` in `ifnunfozygojtuiscrmd` SQL Editor and confirm 0 conflicting public tables, 0 existing Auth users, `postgis`/`pgcrypto` availability, and Auth column parity.
2. **Capture & Apply Full Target Schema (`P0-1`)**: Capture live `pg_dump --schema-only --schema=public` from `snvfpzjovkjjdslgmwjy`, verify parity for all 94 tables/views and 316 RPCs, and apply to `ifnunfozygojtuiscrmd` (reconciling with `03_target_schema.sql`).
3. **Migrate 54 Auth Accounts**: Follow `backend/database-migration/06_auth_migration_plan.md` (with `on_auth_user_created` trigger deferred until after Step 5) and verify `SELECT COUNT(*) FROM auth.users` = `54` and `auth.identities` parity.
4. **Export Approved Data from Source (Read-Only)**:
   ```powershell
   $env:SOURCE_SUPABASE_URL = "https://snvfpzjovkjjdslgmwjy.supabase.co"
   $env:SOURCE_SUPABASE_SERVICE_ROLE_KEY = "<SOURCE_SERVICE_ROLE_KEY>"
   node backend/database-migration/04_reference_data_export.mjs
   ```
5. **Run Target Import Dry-Run First**:
   ```powershell
   $env:TARGET_SUPABASE_URL = "https://ifnunfozygojtuiscrmd.supabase.co"
   $env:TARGET_SUPABASE_SERVICE_ROLE_KEY = "<TARGET_SERVICE_ROLE_KEY>"
   node backend/database-migration/05_reference_data_import.mjs --dry-run
   ```
6. **Execute Real Import (ONLY After Dry-Run Review & Explicit GO Approval)**:
   ```powershell
   node backend/database-migration/05_reference_data_import.mjs
   ```
7. **Post-Import Verification (Read-Only)**: Run `backend/database-migration/08_post_migration_verification.sql` in `ifnunfozygojtuiscrmd` SQL Editor and verify all 18 table counts, `service_prices` sum, `0` invalid prices, soft-delete counts (`0` categories, `1` service), `0` orphan profiles, and `0` rows in excluded operational tables.
