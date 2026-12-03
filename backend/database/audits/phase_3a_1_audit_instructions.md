# Bright & White — Phase 3A.1 Read-Only PostgreSQL Catalog Audit Instructions

## Overview

These two strictly read-only SQL scripts capture the live PostgreSQL catalog metadata from:
- **SOURCE**: `snvfpzjovkjjdslgmwjy` (`phase_3a_1_source_audit.sql`)
- **TARGET**: `ifnunfozygojtuiscrmd` (`phase_3a_1_target_audit.sql`)

Both scripts contain **only `SELECT` statements**. They do not create, alter, drop, insert, update, delete, grant, revoke, or export any passwords, tokens, emails, phone numbers, or user IDs.

---

## How to Run Safely in Supabase Dashboard SQL Editor

> **Important**: Supabase Dashboard SQL Editor displays only the result grid of the **last** `SELECT` statement when multiple queries are run together. Run each numbered `-- SECTION XX` block individually (highlight the block and click **Run**), or execute the full file via read-only `psql` to capture all result sets in one output file.

### Step 1 — Run the Source Audit in the OLD Project (`snvfpzjovkjjdslgmwjy`)

1. Open the Supabase Dashboard for the **OLD (SOURCE)** project **`snvfpzjovkjjdslgmwjy`** → **SQL Editor** → **New Query**.
2. Open `backend/database/audits/phase_3a_1_source_audit.sql`.
3. **Run each numbered section (`SECTION 01` through `SECTION 16`) separately** (highlight one section at a time and click **Run**).
4. **Save the source outputs separately** (e.g., `source_audit_results.txt` outside Git) as JSON or CSV.
5. **Security check before sharing**: Review the `SECTION 10` (`pg_get_functiondef`) output before sharing to verify no hardcoded secrets or credentials were accidentally embedded in any function body.
6. Pay special attention to saving:
   - `SECTION 04` (installed extensions & versions)
   - `SECTION 05` (custom enums)
   - `SECTION 08` (all RLS policies)
   - `SECTION 09` (triggers on `public` and `auth`)
   - `SECTION 10` & `SECTION 11C` (exact definitions and `PUBLIC`/`anon`/`authenticated`/`service_role` execute grants for `handle_new_user`, `has_role`, `is_admin`, `is_manager`, `is_admin_or_manager`, `has_facility_access`, `current_driver_id`, `acquire_or_renew_worker_lease`, `verify_worker_lease`, `release_worker_lease`)
   - `SECTION 12A` & `SECTION 12B` (`auth.users` / `auth.identities` columns, constraints, and `auth.schema_migrations` latest version)
   - `SECTION 13`, `SECTION 14`, `SECTION 15`, and `SECTION 16` (Auth/profile counts, role distribution, approved table row counts, and notification-worker schema/42702 fix check).

### Step 2 — Run the Target Audit in the NEW Project (`ifnunfozygojtuiscrmd`)

1. Switch to the Supabase Dashboard for the **NEW (TARGET)** project **`ifnunfozygojtuiscrmd`** → **SQL Editor** → **New Query**.
2. Open `backend/database/audits/phase_3a_1_target_audit.sql`.
3. **Run each numbered section (`SECTION 01` through `SECTION 13`) separately** and **save the target outputs in a separate file** (e.g., `target_audit_results.txt` outside Git).
4. **Optional Storage query handling (`SECTION 11A` & `SECTION 11B`)**:
   - Always run `SECTION 11A` first (safe catalog check).
   - Run `SECTION 11B` (`SELECT ... FROM storage.buckets`) **only if** `SECTION 11A` returns `storage_buckets_table_exists = true`.
   - If the `storage` schema is not provisioned or `SECTION 11B` fails because `storage.buckets` does not exist, record that result as **`NOT AVAILABLE`** — do **not** treat a missing Storage schema as a failed project audit.
5. Confirm in particular:
   - `SECTION 01`: whether any `public` tables already exist (expected: 0 rows if empty).
   - `SECTION 04A` & `SECTION 04B`: whether `postgis`, `pgcrypto`, `uuid-ossp`, and `pg_trgm` are installed or available.
   - `SECTION 11A` / `SECTION 11B`: Storage availability, buckets, and policies.
   - `SECTION 12A` & `SECTION 12B`: `auth.users` / `auth.identities` column parity and `latest_auth_migration_version` compared against source.
   - `SECTION 13`: `existing_auth_users_count` and `existing_auth_identities_count` (expected: `0` and `0` on a fresh project).

### Optional: Full Capture via `psql` (Read-Only)

If you have read-only `psql` access, you can capture every section in one pass without modifying anything:

```bash
psql "<SOURCE_READONLY_CONN_STRING>" -v ON_ERROR_STOP=1 -f backend/database/audits/phase_3a_1_source_audit.sql > source_audit_output.txt
psql "<TARGET_READONLY_CONN_STRING>" -v ON_ERROR_STOP=1 -f backend/database/audits/phase_3a_1_target_audit.sql > target_audit_output.txt
```

*(Never commit connection strings or output files containing operational details to Git.)*

---

## What We Will Compare Once You Share the Outputs

1. **Auth Compatibility**: Exact column-by-column and constraint parity of `auth.users` and `auth.identities` plus `auth.schema_migrations` version between `snvfpzjovkjjdslgmwjy` and `ifnunfozygojtuiscrmd` (confirming safe direct PostgreSQL preservation of all 54 UUIDs, password hashes, and identities).
2. **Extensions & PostGIS**: Confirming `postgis` and `pgcrypto` availability on `ifnunfozygojtuiscrmd`.
3. **Live Source Schema Baseline**: Exact live constraints, RLS policies, triggers, functions, and grants on `snvfpzjovkjjdslgmwjy` (eliminating drift between local migration files and live production).
4. **Target Cleanliness**: Verifying zero conflicting tables, policies, buckets, or Auth users on `ifnunfozygojtuiscrmd`.
