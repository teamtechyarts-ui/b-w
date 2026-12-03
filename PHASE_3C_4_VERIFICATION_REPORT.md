# Bright & White — Phase 3C.4 Remediation Preparation & Verification Report

- **Date**: 2026-11-28
- **Target Supabase Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Source Reference Project**: `snvfpzjovkjjdslgmwjy`
- **Status**: **`SCHEMA & VERIFICATION SQL READY FOR OWNER REVIEW — OPTION A DATA MIGRATION BLOCKED PENDING SOURCE ROW EXPORT`**
- **Safety Confirmation**: Zero SQL executed; zero connections made to target database during preparation; zero production application code modified; zero RLS disabled; zero `anon` grants; zero Auth-dependent records migrated.

---

## 1. Exact Source Evidence

All definitions in [PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql) were derived directly from the live read-only source OpenAPI schema (`snvfpzjovkjjdslgmwjy`) and these source migration files in `backend/supabase/migrations/`:

| Object | Source Migration Reference(s) | Live Source Columns |
|---|---|---:|
| `public.facilities` (`latitude`, `longitude`) | `20260907155337_consolidated_backend_schema.sql` | `numeric(10,7)` nullable, no default |
| `public.facility_employees` (`employee_role`) | `20260907155337_consolidated_backend_schema.sql` | `text NOT NULL`, no default |
| `public.offers` | `20260907155337_*`, `20260908061134_*`, `20260920293000_9g_admin_growth_programs.sql` | 12 |
| `public.offer_redemptions` | `20260920293000_9g_admin_growth_programs.sql` | 9 |
| `public.package_subscriptions` | `20260907155337_*`, `20260908061134_*`, `20260918170000_6s_package_purchase_usage.sql` | 12 |
| `public.package_usage` | `20260907155337_*`, `20260908061134_*`, `20260918170000_6s_package_purchase_usage.sql` | 9 |
| `public.referrals` | `20260907155337_*`, `20260908061134_*` | 7 |
| `public.loyalty_point_transactions` | `20260907155337_*`, `20260908061134_*` | 9 |
| `public.admin_growth_settings` | `20260920293000_9g_admin_growth_programs.sql`, `20260921200000_customer_driver_consistency.sql` | 7 |
| `public.admin_catalogue_audit` | `20260920280000_9e_admin_catalogue_pricing.sql` | 7 |
| `public.admin_growth_audit` | `20260920293000_9g_admin_growth_programs.sql` | 8 |
| `public.admin_staff_action_audit` | `20260920260000_9c_admin_staff_audit.sql` | 6 |
| `public.financial_audit_logs` | `20260907155337_*`, `20260908061134_*` | 8 |
| `public.admin_activity_logs` | `20260907155337_*`, `20260908061134_*` | 10 |

---

## 2. Exact Target Differences

- **`public.facilities`**: Target has `id, name, address, location, phone, email, is_active, created_at, updated_at` — missing `latitude numeric(10,7)` and `longitude numeric(10,7)`. Added via `ADD COLUMN IF NOT EXISTS` (nullable, **no coordinate backfill**).
- **`public.facility_employees`**: Target has `id, facility_id, profile_id, is_active, created_at, updated_at` — missing `employee_role text NOT NULL`. Added via a guarded `DO` block that:
  - If `employee_role` does not exist: checks `SELECT COUNT(*) FROM public.facility_employees`, aborts with an explicit exception if any rows are present, and executes `ALTER TABLE public.facility_employees ADD COLUMN employee_role text NOT NULL` with no default and no fabricated role backfill.
  - If `employee_role` already exists: validates `type = text`, `attnotnull = true`, and `default IS NULL`, raising a descriptive exception if any existing attribute differs (never silently accepting an incompatible column or altering/backfilling existing rows).
- **12 Missing Empty Tables**: None of the 12 growth/package/audit tables exist on `ifnunfozygojtuiscrmd`. All FK parents (`orders`, `customers`, `profiles`, `packages`, `package_services`, `services`) already exist after Phase 3C.3. Zero new enums required.
- **`public.checkout_pricing_policies`**: Column names, types, nullability, and defaults match source 100% (`id`, `pickup_delivery_fee`, `free_delivery_threshold`, `gst_rate_percent`, `effective_from`, `created_by`, `minimum_order_amount`; only column ordinal position of `created_by` differs, which is safe with explicit column names). Target currently has **`0` rows**.

---

## 3. Section C — `checkout_pricing_policies` (Option A): **`BLOCKED`**

- **Why `BLOCKED`**: Earlier read-only source inspection confirmed `snvfpzjovkjjdslgmwjy` has `3` `checkout_pricing_policies` rows (`2` with non-null `created_by → profiles(id)` and **`1` with `created_by IS NULL`**). However, this workspace's `backend/.env` is now pointed at the target project (`ifnunfozygojtuiscrmd`) and the exact live field values (`id`, `pickup_delivery_fee`, `free_delivery_threshold`, `gst_rate_percent`, `effective_from`, `minimum_order_amount`) of that single source row were not saved to disk.
- **No Fabricated Policy**: Per strict safety rules, no placeholder or fabricated `INSERT` script was generated.
- **Exact Read-Only Source Query to Unblock Option A** (run in **SOURCE `snvfpzjovkjjdslgmwjy` SQL Editor**):
  ```sql
  SELECT
    format(
      'INSERT INTO public.checkout_pricing_policies (id, pickup_delivery_fee, free_delivery_threshold, gst_rate_percent, effective_from, created_by, minimum_order_amount) VALUES (%L::uuid, %s, %s, %s, %L::timestamptz, NULL, %s) ON CONFLICT (id) DO NOTHING;',
      id,
      pickup_delivery_fee,
      free_delivery_threshold,
      gst_rate_percent,
      effective_from,
      minimum_order_amount
    ) AS target_insert_sql,
    id,
    pickup_delivery_fee,
    free_delivery_threshold,
    gst_rate_percent,
    effective_from,
    (effective_from <= now()) AS active_now,
    created_by,
    minimum_order_amount
  FROM public.checkout_pricing_policies
  WHERE created_by IS NULL
  ORDER BY effective_from DESC;
  ```
  Review the returned 1 row (confirming `created_by IS NULL` and original UUID), then execute that exact `INSERT ... ON CONFLICT (id) DO NOTHING;` in the **TARGET (`ifnunfozygojtuiscrmd`) SQL Editor** as a separate data step after `PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql`.

---

## 4. Section D — Backend Compatibility Proposal (Not Yet Implemented)

1. **`AdminCatalogueService.overview()` (`backend/src/modules/admin-management/admin-catalogue.service.ts:53-59`)**:
   - **Why HTTP 400 occurs on empty `checkout_pricing_policies`**: Line 53 checks `if (... || !policies.data) throw new BadRequestException('Unable to load commercial configuration');`. Because `.maybeSingle()` returns `{ data: null, error: null }` when `checkout_pricing_policies` has `0` rows (or only future-dated rows), the service treats missing runtime configuration as a client `400 Bad Request`.
   - **Safe Proposal (zero hardcoded business/pricing defaults)**:
     - Separate database query errors from missing configuration: if any query returns a Supabase error with `PGRST205`/`42P01`/`42703`/`08*`/`57*`, log `error.code` and `error.message` via `Logger` and throw `503 ServiceUnavailableException('Commercial configuration data is temporarily unavailable')`.
     - If all queries succeed but `!policies.data` (no active `checkout_pricing_policies` row exists), log a clear warning (`No active checkout_pricing_policies record configured`) and throw `503 ServiceUnavailableException('Active checkout pricing policy is not configured')` (or, if the frontend supports `policy: null`, return `policy: null` after verifying `adminCatalogueApi.ts` — never invent hardcoded INR/GST numbers).
2. **`PGRST205` & `42703` Error Classification Across Remaining Services**:
   - In `admin-catalogue.service.ts`, `staff.service.ts`, `admin-growth.service.ts`, and `analytics-reports.service.ts`, log `(error.code, error.message)` via NestJS `Logger` (no secrets) and map `PGRST205`, `42P01`, `42703`, `08*`, and `57*` to `503 ServiceUnavailableException` instead of `400 BadRequestException`.

---

## 5. Files Created

1. [PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql) — Schema-only DDL (3 column additions + 12 FK-ordered empty tables + 13 indexes + RLS enablement + 12 admin policies + `REVOKE FROM anon` + `NOTIFY pgrst, 'reload schema';`).
2. [PHASE_3C_4_TARGET_VERIFICATION_SQL.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_4_TARGET_VERIFICATION_SQL.sql) — Strictly read-only 6-section verification suite using `VALUES ... LEFT JOIN` so missing objects always appear as `false`.
3. [PHASE_3C_4_VERIFICATION_REPORT.md](file:///D:/techyArts/B-W/PHASE_3C_4_VERIFICATION_REPORT.md) — This review report.

---

## 6. Static SQL Safety Checks

- `PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql`:
  - `tables`: `12`, `hasData`: **`false`**, `hasAuthDdl`: **`false`**, `hasGrantAnon`: **`false`**, `hasDisableRls`: **`false`**
  - `notifyIsLast`: **`true`**, `nonJsonbCasts`: **`0`**, `revokeAll12`: **`true`**, `fkDefects`: **`[]`**, `indexDefects`: **`[]`**
- `PHASE_3C_4_TARGET_VERIFICATION_SQL.sql`:
  - `stmts`: `7`, `nonSel`: **`0`**, `mut`: **`false`**

---

## 7. Execution Order & Manual Verification Steps (After Owner Approval)

1. **Step 1 (Schema-Only)**: Review and manually execute [PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql) in Target (`ifnunfozygojtuiscrmd`) SQL Editor.
2. **Step 2 (Option A Policy Data — Separate)**: Run the Section 3 read-only query in Source (`snvfpzjovkjjdslgmwjy`) SQL Editor, verify the single `created_by IS NULL` record, and manually execute the generated `INSERT ... ON CONFLICT (id) DO NOTHING;` in Target (`ifnunfozygojtuiscrmd`) SQL Editor.
3. **Step 3 (Target Verification)**: Execute [PHASE_3C_4_TARGET_VERIFICATION_SQL.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_4_TARGET_VERIFICATION_SQL.sql) in Target (`ifnunfozygojtuiscrmd`) SQL Editor and confirm:
   - Section 1 (Policy & Full Effective Privilege Model): All 12 tables show `table_exists = true`, `rls_enabled = true`, `policy_exists = true`, `policy_roles_ok = true` (`{authenticated}`), `policy_cmd_ok = true` (`ALL`), `policy_permissive_ok = true` (`PERMISSIVE`), `policy_using_ok = true` (`is_admin_or_manager()`), `policy_with_check_ok = true` (`is_admin_or_manager()`), `anon_select/insert/update/delete = false` (all 4), `auth_select/insert/update/delete = true` (gated by RLS), and `svc_select/insert/update/delete = true`. Flag any unexpected privilege or policy result for manual review.
   - Section 2: All 3 columns show `column_exists = true` with exact types/nullability.
   - Section 3: All 13 indexes show `index_exists = true`.
   - Section 4: Every table has `pk_count = 1` and expected `fk_count`.
   - Section 5: `active_policies >= 1` and exact source UUID preserved (after Step 2).
   - Section 6: All 12 tables show `in_public_catalog = true`, `service_role_can_select = true` *(catalog & privilege check only — does not prove PostgREST schema-cache visibility)*.
4. **Step 4 (Runtime API Visibility Verification)**: Re-test all 6 local admin endpoints (`catalogue`, `staff`, `facilities/locations`, `growth`, `analytics/report`, `analytics/audit`) against `ifnunfozygojtuiscrmd` to confirm PostgREST schema-cache visibility and `200 OK` responses.

---

## 8. Remaining Limitations

1. **Option A (`checkout_pricing_policies`) Remains `BLOCKED`** until the owner runs the Section 3 read-only query in Source (`snvfpzjovkjjdslgmwjy`), verifies `active_now = true` and `created_by IS NULL`, and reviews the exact source values.
2. **Backend Code Hardening Not Yet Applied**: `AdminCatalogueService.overview()`, `StaffService`, `AdminGrowthService`, and `AnalyticsReportsService` have not been modified yet; `GET /v1/admin/catalogue` will continue returning `400` if `checkout_pricing_policies` has `0` active rows.
3. **PostgREST Schema-Cache Visibility**: SQL catalog checks cannot prove PostgREST reloaded its schema cache; runtime HTTP endpoint testing (Step 4) is mandatory.
4. **Granular Non-Admin RLS Policies & Write RPCs**: Baseline `admin_manage_<table>` policies cover admin access; granular customer/driver/facility self-access RLS policies and write RPCs still require full source `pg_dump` parity before full production cutover.
