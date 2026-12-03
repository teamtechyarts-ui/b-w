# Bright & White — Phase 3C.2: Public Data Migration Audit (Remediated)

- **Source Supabase Project**: `snvfpzjovkjjdslgmwjy` (`https://snvfpzjovkjjdslgmwjy.supabase.co`)
- **Target Supabase Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Status**: **`READY FOR MANUAL REVIEW`** *(Stage 1 is NOT approved for execution yet; Stage 2 remains BLOCKED on Auth migration approval.)*
- **Safety Confirmation**: Strictly read-only inspection against source (`snvfpzjovkjjdslgmwjy`). Zero SQL executed against either database; zero writes; zero Auth INSERTs; zero secret values exported.

---

## 1. Executive Summary

- **Stage 1 (10 Auth-independent tables — 431 rows)**: Live source counts, column types, FKs, PostGIS EWKB point, numeric totals (`SUM(service_prices.price) = 46511.00`), and soft-delete counts (`1` service, `0` categories) are verified with `0` integrity anomalies. Complete **live target catalog verification** (columns, types, nullability, defaults, PK/UNIQUE/FK/CHECK constraints, indexes) and **full row-content deterministic fingerprints** (every migrated column) are prepared in [PHASE_3C_2_TARGET_VERIFICATION_SQL.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_2_TARGET_VERIFICATION_SQL.sql) and [PHASE_3C_2_SOURCE_EXPORT_QUERIES.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_2_SOURCE_EXPORT_QUERIES.sql).
- **Stage 2 (4 Auth-dependent tables — 85 rows)**: `profiles` (54), `profile_roles` (25), `facility_employees` (1), `drivers` (5) remain **BLOCKED** pending official Supabase Support guidance on Auth migration.
- **Additional Runtime Configuration Audit (4 tables)**: Audited separately in Section 7 below. All four previously reported counts (`3`, `44`, `2`, `5`) are confirmed **SOURCE** counts; **TARGET** counts remain unverified. Crucially, `checkout_pricing_policies` has **2 rows with non-null `created_by` (`FK → profiles.id`)**, making it **Auth-dependent (Stage 2R)**, whereas `order_status_transitions`, `app_version_configs`, and non-secret `system_configurations` (`0` secret rows, `0` non-null `updated_by` rows) are **Auth-independent (Stage 1R)**.

---

## 2. Current Verified Migration State

| Domain | Source (`snvfpzjovkjjdslgmwjy`) | Target (`ifnunfozygojtuiscrmd`) | Verification Status |
|---|---:|---:|---|
| PostgreSQL / GoTrue | PG 17 / GoTrue `v2.199.0` | PG 17 / GoTrue `v2.199.0` | Verified |
| `auth.schema_migrations` | 85 versions | 85 matching versions | Verified |
| `auth.users` / `auth.identities` | 54 / 59 (54 email, 5 phone, 54 bcrypt `$2a$`) | 0 / 0 | **BLOCKED** (awaiting Supabase Support) |
| Target Public Schema | Live production | 21 tables prepared manually | **Live target catalog comparison pending owner Stage 0B** |
| Storage Buckets | 6 private buckets | 6 private buckets created | Verified (no file migration required) |
| Excluded Operational Data | Customers, orders, payments, refunds, deliveries, claims, 731 notifications, worker leases, sessions | 0 rows | **EXCLUDED** |

---

## 3. Source vs. Target Schema Verification Requirement

> **Important**: `03_target_schema.sql` is **NOT** used as a substitute for inspecting the live target database `ifnunfozygojtuiscrmd`.

Because this workspace has no direct SQL connection to `ifnunfozygojtuiscrmd`, live schema parity for all 10 Stage 1 tables must be verified directly against PostgreSQL system catalogs (`pg_attribute`, `pg_attrdef`, `pg_constraint`, `pg_indexes`) by running:
1. **Section 2** of [PHASE_3C_2_SOURCE_EXPORT_QUERIES.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_2_SOURCE_EXPORT_QUERIES.sql) in the **SOURCE** SQL Editor.
2. **Section 0B-2** of [PHASE_3C_2_TARGET_VERIFICATION_SQL.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_2_TARGET_VERIFICATION_SQL.sql) in the **TARGET** SQL Editor.

Both scripts produce identical per-table MD5 hashes for:
- `columns_schema_hash` (column order, name, exact `format_type`, nullability, default expression, identity/generated flags)
- `constraints_schema_hash` (all PK, UNIQUE, FK, CHECK constraint definitions)
- `indexes_schema_hash` (all index names and definitions)

---

## 4. Verified Source Data Counts (14 Approved Tables)

| Stage | Table | Live Source Rows | Target Rows | Auth Dependency | Migration Status |
|---|---|---:|---:|---|---|
| **1A** | `public.roles` | **5** | *Verify in Stage 0B* | None | Pending Review / Stage 0B |
| **1A** | `public.permissions` | **8** | *Verify in Stage 0B* | None | Pending Review / Stage 0B |
| **1A** | `public.facilities` | **1** | *Verify in Stage 0B* | None | Pending Review / Stage 0B |
| **1A** | `public.service_categories` | **14** | *Verify in Stage 0B* | None | Pending Review / Stage 0B |
| **1A** | `public.packages` | **0** | *Verify in Stage 0B* | None | Empty (verify 0) |
| **1B** | `public.role_permissions` | **0** | *Verify in Stage 0B* | None (`roles`, `permissions`) | Empty (verify 0) |
| **1B** | `public.services` | **137** | *Verify in Stage 0B* | None (`service_categories`) | Pending Review / Stage 0B |
| **1C** | `public.service_prices` | **266** | *Verify in Stage 0B* | None (`services`, nullable `facilities`) | Pending Review / Stage 0B |
| **1C** | `public.package_services` | **0** | *Verify in Stage 0B* | None (`packages`, `services`) | Empty (verify 0) |
| **1C** | `public.package_service_limits` | **0** | *Verify in Stage 0B* | None (`packages`, `services`) | Empty (verify 0) |
| | **Stage 1 Subtotal** | **431** | *Pending* | **0 Auth dependencies** | **NOT YET EXECUTED** |
| **2A** | `public.profiles` | **54** | 0 | **`auth.users(id)`** | **BLOCKED** |
| **2B** | `public.profile_roles` | **25** *(legacy docs say 24)* | 0 | **`profiles(id)`** + `roles(id)` | **BLOCKED** |
| **2B** | `public.facility_employees` | **1** | *Verify* | **`profiles(id)`** + `facilities(id)` | **BLOCKED** |
| **2B** | `public.drivers` | **5** | *Verify* | **`profiles(id)`** | **BLOCKED** |
| | **Stage 2 Subtotal** | **85** | | **Requires 54 target `auth.users`** | **BLOCKED** |

---

## 5. Foreign-Key Dependency Graph

```mermaid
flowchart TD
    R[roles - 5] --> RP[role_permissions - 0]
    P[permissions - 8] --> RP
    SC[service_categories - 14] --> S[services - 137]
    S --> SP[service_prices - 266]
    F[facilities - 1] -. nullable FK .-> SP
    PKG[packages - 0] --> PS[package_services - 0]
    S --> PS
    PKG --> PSL[package_service_limits - 0]
    S --> PSL

    AU["auth.users - 54 (BLOCKED)"] --> PR["profiles - 54 (BLOCKED)"]
    PR --> PRO["profile_roles - 25 (BLOCKED)"]
    R --> PRO
    PR --> FE["facility_employees - 1 (BLOCKED)"]
    F --> FE
    PR --> D["drivers - 5 (BLOCKED)"]
    PR -. created_by FK on 2/3 rows .-> CPP["checkout_pricing_policies - 3 (Stage 2R BLOCKED)"]
```

---

## 6. Conflict Detection & Full Row-Content Verification Policy

- **Why `ON CONFLICT (id) DO NOTHING` Alone Is Insufficient**:
  - `ON CONFLICT (id) DO NOTHING` prevents overwriting existing rows, and secondary unique constraints (`roles.code`, `permissions.code`, `service_categories.name`, `service_prices(service_id, facility_id, effective_from)`) still raise `23505` and roll back the entire `BEGIN...COMMIT` transaction.
  - However, if a target table were non-empty with a colliding `id`, `ON CONFLICT (id) DO NOTHING` would silently skip that row.
- **Mandatory Proof Chain (Zero Destructive SQL)**:
  1. **Pre-Import Gate (Stage 0B-1)**: Prove `target_count = 0` for all 10 Stage 1 tables before running any `INSERT`.
  2. **Post-Import Count & PK Proof (Section 1 & 2)**: Prove `target_count = expected_source_count` (431 total) and `target.pk_hash = source.pk_hash`.
  3. **Post-Import Full Row-Content Proof (Section 2)**: Prove `target.full_content_hash = source.full_content_hash` across **every migrated column** (with `<NULL>` tokens, UTC timestamps, fixed-scale numerics, lowercase UUIDs, PostGIS EWKB hex, and `ORDER BY lower(id::text)`).
  4. **Post-Import Conflict & Integrity Proof (Section 3)**: Prove `0` duplicate unique keys, `0` FK orphans, `SUM(price) = 46511.00`, `1` soft-deleted service, and exact PostGIS SRID 4326 coordinates.

---

## 7. Separate Audit: Additional Runtime Configuration Tables (4 Tables)

All four previously reported counts (`3`, `44`, `2`, `5`) were independently re-verified read-only on **SOURCE (`snvfpzjovkjjdslgmwjy`)**. **TARGET (`ifnunfozygojtuiscrmd`) counts are NOT YET VERIFIED** (check via Section 0B-1 of `PHASE_3C_2_TARGET_VERIFICATION_SQL.sql`).

| Table | Verified Source Rows | Target Rows | PK / Unique | Foreign Keys & Live Usage | Secret / Sensitive Fields | Required Before Cutover? | Separate Scope Decision |
|---|---:|---:|---|---|---|---|---|
| `public.checkout_pricing_policies` | **3** | *Unverified* | PK `id` (uuid) | `created_by → profiles(id)` (**2 of 3 rows have non-null `created_by`**) | None (delivery fee, free threshold, GST %, min order amount) | **YES** (checkout & pricing APIs) | **DEFER TO STAGE 2R (BLOCKED on `profiles`)** — do not nullify `created_by` |
| `public.order_status_transitions` | **44** | *Unverified* | Composite PK `(from_status, to_status)` (`public.order_status`) | None | None (order state-machine transitions) | **YES** (order creation & status triggers/RPCs) | **APPROVE FOR STAGE 1R (Auth-independent)** after live target catalog check |
| `public.app_version_configs` | **2** (`android`, `ios`) | *Unverified* | PK `id` (uuid), `UNIQUE(platform)` | None *(Note: live source has `store_url`, `update_title`, `update_message`, `maintenance_message` as `NOT NULL`)* | None (min/latest version, store URL, maintenance message) | **YES** (mobile app startup version gate) | **APPROVE FOR STAGE 1R (Auth-independent)** after live target catalog check |
| `public.system_configurations` | **5** (`5` non-secret, **`0` secret**) | *Unverified* | PK `config_key` (text) | `updated_by → profiles(id)` (**0 of 5 rows have non-null `updated_by`**) | `is_secret` boolean column exists; **all 5 live rows have `is_secret = false`** (`claim_period_days`, `pickup_otp_required`, `delivery_otp_required`, `delivery_photo_required`, `driver_location_update_seconds`) | **YES** (claim window, OTP/photo rules, driver telemetry interval) | **APPROVE FOR STAGE 1R (Non-secret only, `WHERE is_secret = false`)** — never export secrets |

---

## 8. Remaining Blockers

1. **Owner Approval & Stage 0B Live Target Verification**: Stage 1 is **NOT approved for execution** until the owner runs Section 2 on Source and Section 0B-1/0B-2 on Target and confirms 100% live schema hash parity + 0 existing rows on all 10 Stage 1 tables.
2. **Auth Migration Approval (Blocks Stage 2 & Stage 2R)**: Official Supabase Support confirmation is required before migrating `auth.users` (54), `auth.identities` (59), `profiles` (54), `profile_roles` (25), `facility_employees` (1), `drivers` (5), and `checkout_pricing_policies` (3).
3. **Owner Scope Sign-Off for Runtime Config Stage 1R**: Confirm whether `order_status_transitions` (44), `app_version_configs` (2), and non-secret `system_configurations` (5) should have a separate reviewed Stage 1R SQL script generated after Stage 1 completes.
