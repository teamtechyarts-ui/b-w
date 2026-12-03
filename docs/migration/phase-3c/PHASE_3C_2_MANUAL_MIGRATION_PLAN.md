# Bright & White — Phase 3C.2: Manual Public Data Migration Plan (Remediated)

- **Source Project**: `snvfpzjovkjjdslgmwjy`
- **Target Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Status**: **`READY FOR MANUAL REVIEW`** *(Stage 1 is NOT approved for execution yet.)*
- **SQL Files**:
  - Source Read-Only Audit & Fingerprints: [PHASE_3C_2_SOURCE_EXPORT_QUERIES.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_2_SOURCE_EXPORT_QUERIES.sql)
  - Target Read-Only Preflight & Post-Import Verification: [PHASE_3C_2_TARGET_VERIFICATION_SQL.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_2_TARGET_VERIFICATION_SQL.sql)
  - Target Stage 1 Import SQL (10 Auth-Independent Tables, 431 Rows): [PHASE_3C_2_TARGET_IMPORT_SQL.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_2_TARGET_IMPORT_SQL.sql)

---

## Stage 0 — Live Source vs. Live Target Schema & Empty-Table Comparison (MANDATORY STOP GATE)

> Do **not** rely on `03_target_schema.sql` to assume target schema parity. Execute both read-only sessions below and compare their outputs directly.

### Step 0A — Source Session (`snvfpzjovkjjdslgmwjy` SQL Editor)
1. Execute **Sections 1, 2, 3, and 4** of `PHASE_3C_2_SOURCE_EXPORT_QUERIES.sql`.
2. Record the output tables:
   - **Table A (Counts)**: `roles=5`, `permissions=8`, `facilities=1`, `service_categories=14`, `packages=0`, `role_permissions=0`, `services=137`, `service_prices=266`, `package_services=0`, `package_service_limits=0`.
   - **Table B (Catalog Hashes)**: `columns_schema_hash`, `constraints_schema_hash`, `indexes_schema_hash` for all 10 Stage 1 tables.
   - **Table C (Row-Content Fingerprints)**: `pk_hash` and `full_content_hash` for all 6 non-empty Stage 1 tables.

### Step 0B — Target Session (`ifnunfozygojtuiscrmd` SQL Editor)
1. Execute **Sections 0B-1 and 0B-2** of `PHASE_3C_2_TARGET_VERIFICATION_SQL.sql`.
2. Perform an explicit side-by-side comparison:
   - **Empty-Table Check (0B-1)**: Every one of the 10 Stage 1 tables MUST show `target_count = 0`.
   - **Columns Parity (0B-2a vs Source 2a)**: Every table's `column_count` and `columns_schema_hash` MUST match Source 1:1. If any hash differs, compare the detailed column listing immediately below 0B-2a to identify exact order/type/nullability/default differences.
   - **Constraints Parity (0B-2b vs Source 2b)**: Every table's `constraint_count` and `constraints_schema_hash` (PK, UNIQUE, FK, CHECK) MUST match Source 1:1.
   - **Indexes Parity (0B-2c vs Source 2c)**: Every table's `index_count` and `indexes_schema_hash` MUST match Source 1:1.
   - **Extensions & Sequences (0B-2d)**: Confirm `postgis` and `pgcrypto` are installed and `0` owned identity/serial sequences exist.

**STOP GATE 0**: Do **NOT** proceed to Stage 1 if any Stage 1 table has `target_count > 0` or any schema/constraint/index hash differs without documented resolution.

---

## Stage 1 — Manual Import of 10 Auth-Independent Tables (431 Rows)

*(Execute ONLY after Stage 0 passes and the owner explicitly approves execution.)*

### FK-Safe Order Inside `PHASE_3C_2_TARGET_IMPORT_SQL.sql`
1. **Stage 1A (Root)**: `roles` (5) → `permissions` (8) → `facilities` (1, PostGIS EWKB) → `service_categories` (14) → `packages` (0, no-op)
2. **Stage 1B (Child Level 1)**: `role_permissions` (0, no-op) → `services` (137, incl. 1 soft-deleted row)
3. **Stage 1C (Child Level 2)**: `service_prices` (266, `SUM=46511.00`) → `package_services` (0, no-op) → `package_service_limits` (0, no-op)

### Conflict Detection Policy (`ON CONFLICT (id) DO NOTHING`)
- The script runs in a single `BEGIN; ... COMMIT;` transaction with `ON CONFLICT (id) DO NOTHING`.
- Any secondary unique-key conflict (`roles.code`, `permissions.code`, `service_categories.name`, `service_prices(service_id, facility_id, effective_from)`) raises PostgreSQL `23505` and rolls back the entire transaction atomically.
- Never use `DELETE` or `TRUNCATE` to resolve conflicts. If a conflict ever occurs, abort, inspect the conflicting row, and resolve via reviewed manual intervention.

---

## Stage 1 Post-Import Verification (Proof of Complete Equality — Target SQL Editor)

Execute **Sections 1, 2, and 3** of `PHASE_3C_2_TARGET_VERIFICATION_SQL.sql` on `ifnunfozygojtuiscrmd` and confirm **ALL FIVE** criteria pass:

| Verification Proof | Query Location | Expected Pass Criterion |
|---|---|---|
| **1. Exact Row Counts (0 Skipped)** | Target Section 1 | `count_match = true` for all 10 tables (`431` total rows) |
| **2. Exact Primary-Key Set** | Target Section 2 vs Source Section 4 | `target.pk_hash = source.pk_hash` for all 6 non-empty tables |
| **3. Full Row-Content Equality (Every Column)** | Target Section 2 vs Source Section 4 | `target.full_content_hash = source.full_content_hash` for all 6 non-empty tables (includes explicit `<NULL>`, UTC timestamps, fixed-scale numerics, lowercase UUIDs, PostGIS EWKB hex) |
| **4. Zero Unique-Key Conflicts & Zero FK Orphans** | Target Section 3 | `0` duplicates on all unique keys; `0` FK orphans |
| **5. Domain, Soft-Delete & PostGIS Parity** | Target Section 3 | `service_prices_sum = 46511.00`, `invalid_prices = 0`, `invalid_date_ranges = 0`, `soft_deleted_categories = 0`, `soft_deleted_services = 1`, `facilities`: `srid = 4326`, `geog_lat = 17.3328127`, `geog_lon = 78.5795357`, `location_ewkb_hex` matches Source |

> Do **not** declare Stage 1 verified from row counts or `pk_hash` alone — **`full_content_hash` MUST match Source character-for-character on every table.**

---

## Separate Plan: Runtime Configuration Tables (Stage 1R & Stage 2R)

### Stage 1R — Auth-Independent Runtime Config (Requires Separate Owner Scope Approval)
Once Stage 1 passes and target catalog/empty-table checks (0B-1) confirm 0 rows on target, generate a separate reviewed SQL script for:
1. `public.order_status_transitions` (44 source rows) — required for order state-machine transitions.
2. `public.app_version_configs` (2 source rows: `android`, `ios`) — required for mobile startup version check *(verify `NOT NULL` columns `store_url`, `update_title`, `update_message`, `maintenance_message` on target first)*.
3. `public.system_configurations` (`WHERE is_secret = false` only — 5 source rows, `0` secret rows, `0` non-null `updated_by` rows) — never export or script any `is_secret = true` record.

### Stage 2R — Auth-Dependent Runtime Config (**BLOCKED on Stage 2 `profiles`**)
- `public.checkout_pricing_policies` (3 source rows; **2 rows have non-null `created_by → profiles(id)`**) — must wait until `auth.users` and `public.profiles` exist on target so `created_by` UUIDs are preserved without alteration.

---

## Stage 2 — Auth-Dependent Tables (**STRICTLY BLOCKED**)

Deferred until official Supabase Support confirmation and approved Auth transfer of the 54 `auth.users` / 59 `auth.identities` records:
1. `public.profiles` (54 rows)
2. `public.profile_roles` (25 rows)
3. `public.facility_employees` (1 row)
4. `public.drivers` (5 rows)
5. `public.checkout_pricing_policies` (3 rows — Stage 2R)

---

## Sequence Synchronization & Rollback
- **Sequences**: `0` `SERIAL`/`IDENTITY` sequences exist on any of the 14 included tables or 4 runtime config tables (confirmed via Section 0B-2d); no `setval()` reset is needed.
- **Rollback**: Source `snvfpzjovkjjdslgmwjy` is never modified. Target Stage 1 runs inside one atomic `BEGIN...COMMIT` transaction so any constraint error rolls back cleanly.
