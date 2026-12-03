# Bright & White — Phase 3C.4: Admin API Runtime Failure Audit

- **Date**: 2026-11-28
- **Target Supabase Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Audit Mode**: **STRICTLY READ-ONLY** — Zero database modifications, zero code edits, zero SQL executed.
- **Target Live State Observed**: `53` public relations (Phase 3C.3 operational tables & 5 analytics views are present).

---

## Executive Summary

Live read-only probing of every Supabase query executed by the 6 failing admin endpoints proved **zero request-validation failures, zero RLS/permission failures, and zero RPC failures**. Every failure traces to one of three concrete gaps on `ifnunfozygojtuiscrmd`:

1. **Missing Columns on 2 Existing Target Tables (`42703`)**:
   - `public.facilities` is missing `latitude` and `longitude` (causes `GET /v1/admin/facilities/locations` → **`503`**).
   - `public.facility_employees` is missing `employee_role` (causes `GET /v1/admin/staff` → **`400`**).
2. **Missing Empty Growth, Package & Audit Tables (`PGRST205`)**:
   - **11 missing tables** (`offers`, `offer_redemptions`, `package_subscriptions`, `package_usage`, `referrals`, `loyalty_point_transactions`, `admin_growth_settings`, `admin_catalogue_audit`, `admin_growth_audit`, `admin_staff_action_audit`, `financial_audit_logs`) cause `GET /v1/admin/catalogue` (`400`), `GET /v1/admin/growth` (`400`), `GET /v1/admin/analytics/report` (`503`), and `GET /v1/admin/analytics/audit` (`503`).
3. **Missing Required Runtime Pricing Policy Row (Data Gap)**:
   - `public.checkout_pricing_policies` exists on target but has **`0` rows**. `AdminCatalogueService.overview()` (`admin-catalogue.service.ts:53`) rejects `!policies.data` with HTTP `400`, so `GET /v1/admin/catalogue` will continue returning `400` even after missing tables are created unless an active pricing policy row exists (or the service handles an empty policy table gracefully).

---

## 1. Endpoint-by-Endpoint Dependency Matrix

All 6 endpoints pass global `SupabaseAuthGuard` + `@UseGuards(RolesGuard)` + `@Roles('admin')` and query via trusted server-side `this.supabase.admin` (`SUPABASE_SECRET_KEY`).

| # | Endpoint & Status | Frontend Caller | Backend Controller & Service | Tables / Columns / RPCs Accessed | Dependency Classification |
|---:|---|---|---|---|---|
| 1 | `GET /v1/admin/catalogue` (**400**) | `mobile/src/services/adminCatalogueApi.ts:9` | `AdminCatalogueController.overview()` → `AdminCatalogueService.overview()` (`admin-catalogue.service.ts:38-63`) | `service_categories` (14), `services` (136 active), `service_prices` (266), `package_services` (0), `packages` (0), `checkout_pricing_policies` (**0 rows — required**), `package_subscriptions`, `admin_catalogue_audit`; 0 RPCs | `package_subscriptions`: **TABLE MISSING**; `admin_catalogue_audit`: **TABLE MISSING**; `checkout_pricing_policies`: **EXISTS AND VERIFIED** (empty data triggers `!policies.data` check); others: **EXISTS AND VERIFIED** |
| 2 | `GET /v1/admin/staff` (**400**) | `mobile/src/services/adminStaffApi.ts:22` | `StaffController.list()` → `StaffService.list()` (`staff.service.ts:317-337`) | `profile_roles` + `roles` (admin check), `drivers` + `profiles`, `facility_employees` (`employee_role`) + `profiles` + `facilities`; 0 RPCs | `facility_employees.employee_role`: **COLUMN MISSING** (`42703`); `drivers`, `profiles`, `facilities`: **EXISTS AND VERIFIED** *(note: `StaffService.detail()`/`audit()` also require `admin_staff_action_audit` & `admin_activity_logs` — **TABLE MISSING**)* |
| 3 | `GET /v1/admin/facilities/locations` (**503**) | `mobile/src/services/adminFacilityOversightApi.ts:68` | `AdminFacilityOversightController.listLocations()` → `AdminFacilityOversightService.listLocations()` (`admin-facility-oversight.service.ts:99-127`) | `facilities` (`latitude`, `longitude`, optional `service_radius_meters`), `orders`, `facility_service_pincodes`; 0 RPCs | `facilities.latitude`, `facilities.longitude`: **COLUMN MISSING** (`42703`); `orders`, `facility_service_pincodes`: **EXISTS AND VERIFIED** |
| 4 | `GET /v1/admin/growth` (**400**) | `mobile/src/services/adminGrowthApi.ts:25` | `AdminGrowthController.overview()` → `AdminGrowthService.overview()` (`admin-growth.service.ts:46-135`) | `offers`, `packages` (`validity_days` w/ fallback), `offer_redemptions`, `package_subscriptions`, `package_services`, `services`, `admin_growth_settings`, `referrals`, `loyalty_point_transactions`, `admin_growth_audit`; 0 RPCs | `offers`, `offer_redemptions`, `package_subscriptions`, `admin_growth_settings`, `referrals`, `loyalty_point_transactions`, `admin_growth_audit`: **TABLE MISSING**; `packages.validity_days`: **COLUMN MISSING** (handled by fallback); `packages`, `package_services`, `services`: **EXISTS AND VERIFIED** |
| 5 | `GET /v1/admin/analytics/report?from=2026-10-30&to=2026-11-28` (**503**) | `mobile/src/services/adminReportsApi.ts:29` | `AnalyticsReportsController.report()` → `AnalyticsReportsService.report()` (`analytics-reports.service.ts:61-136`) | **0 views, 0 RPCs**; 15 base-table queries across `orders`, `payment_orders`, `refund_requests`, `order_status_history`, `customer_order_claims`, `driver_assignments`, `facility_order_operations`, `offer_redemptions`, `loyalty_point_transactions`, `package_subscriptions`, `package_usage`, `referrals` | `offer_redemptions`, `loyalty_point_transactions`, `package_subscriptions`, `package_usage`, `referrals`: **TABLE MISSING**; remaining 7 tables: **EXISTS AND VERIFIED** |
| 6 | `GET /v1/admin/analytics/audit?from=2026-10-30&to=2026-11-28&source=all&limit=50&offset=0` (**503**) | `mobile/src/services/adminReportsApi.ts:31` | `AnalyticsReportsController.audit()` → `AnalyticsReportsService.audit()` (`analytics-reports.service.ts:174-199`) | **0 views, 0 RPCs**; 6 audit tables: `admin_staff_action_audit`, `admin_assignment_audit`, `admin_catalogue_audit`, `admin_issue_decision_audit`, `admin_growth_audit`, `financial_audit_logs` | `admin_staff_action_audit`, `admin_catalogue_audit`, `admin_growth_audit`, `financial_audit_logs`: **TABLE MISSING**; `admin_assignment_audit`, `admin_issue_decision_audit`: **EXISTS AND VERIFIED** |

---

## 2. Exact Backend & Supabase Errors (Live Read-Only Probe on `ifnunfozygojtuiscrmd`)

| Endpoint | Failing Query Origin (File:Line) | HTTP Status (PostgREST) | Error Code | Exact Supabase / PostgREST Error Message | Backend HTTP Returned |
|---|---|---:|---|---|---:|
| `/v1/admin/catalogue` | `admin-catalogue.service.ts:49` | `404` | `PGRST205` | `Could not find the table 'public.package_subscriptions' in the schema cache` | `400` |
| `/v1/admin/catalogue` | `admin-catalogue.service.ts:50` | `404` | `PGRST205` | `Could not find the table 'public.admin_catalogue_audit' in the schema cache` | `400` |
| `/v1/admin/catalogue` | `admin-catalogue.service.ts:45-46,53` | `200` (`*/0`) | *(none — empty)* | `!policies.data` triggers `BadRequestException('Unable to load commercial configuration')` | `400` |
| `/v1/admin/staff` | `staff.service.ts:324` | `400` | `42703` | `column facility_employees.employee_role does not exist` | `400` |
| `/v1/admin/facilities/locations` | `admin-facility-oversight.service.ts:101-103` | `400` | `42703` | `column facilities.latitude does not exist` *(both primary & fallback fail)* | `503` |
| `/v1/admin/growth` | `admin-growth.service.ts:48,70,71,74,75,76,77` | `404` | `PGRST205` | `Could not find the table 'public.<offers\|offer_redemptions\|package_subscriptions\|admin_growth_settings\|referrals\|loyalty_point_transactions\|admin_growth_audit>' in the schema cache` | `400` |
| `/v1/admin/growth` | `admin-growth.service.ts:60` *(fallback recovers)* | `400` | `42703` | `column packages.validity_days does not exist` *(caught & retried without column → `200 []`)* | *(non-fatal)* |
| `/v1/admin/analytics/report` | `analytics-reports.service.ts:75-79` | `404` | `PGRST205` | `Could not find the table 'public.<offer_redemptions\|loyalty_point_transactions\|package_subscriptions\|package_usage\|referrals>' in the schema cache` | `503` |
| `/v1/admin/analytics/audit` | `analytics-reports.service.ts:5,7,9,10,183` | `404` | `PGRST205` | `Could not find the table 'public.<admin_staff_action_audit\|admin_catalogue_audit\|admin_growth_audit\|financial_audit_logs>' in the schema cache` | `503` |

---

## 3. Dedicated Analytics Investigation (`analytics/report` & `analytics/audit`)

- **Do NOT depend on the 5 Phase 3C.3 analytics views**: Neither `report()` nor `audit()` queries `admin_revenue_analytics` .. `admin_machine_utilization`. Both query raw base tables directly via `AnalyticsReportsService.rows()` (`analytics-reports.service.ts:48-59`).
- **Date Filtering & Timezone Conversion (`lines 33-46`)**: Strictly UTC (`${fromDay}T00:00:00Z` to `${toDay}+1d T00:00:00Z`), max 366 days. `from=2026-10-30&to=2026-11-28` is valid (30 days). Queries filter `.gte(timestamp, range.from).lt(timestamp, range.toExclusive)` using `created_at`, `paid_at`, `processed_at`, `assigned_at`, `completed_at`, and `received_at`.
- **Audit Source Filtering & Pagination (`lines 174-199`)**: `source=all` queries all 6 tables in `AUDITS`; `limit=50` (`1..100`) and `offset=0` (`0..50000`) are valid. Pagination slices in memory after merging and sorting by `createdAt DESC, id DESC`.
- **RPC Dependencies**: `0` RPCs.
- **Empty-Data Compatibility**: Both endpoints handle `0` rows across all tables cleanly (`0` division-by-zero bugs; `averageOrderValue` and `averageProcessingAgeHours` guard empty arrays). The `503` is 100% caused by the 5 missing growth tables (`report`) and 4 missing audit tables (`audit`).

---

## 4. Root Cause Classification

| Category | Exact Objects | Affected Endpoints | Severity |
|---|---|---|---|
| **COLUMN MISSING (`42703`)** | `public.facilities.latitude`, `public.facilities.longitude` (target currently has `id, name, address, location, phone, email, is_active, created_at, updated_at`) | `/v1/admin/facilities/locations` (`503`) | **P1** |
| **COLUMN MISSING (`42703`)** | `public.facility_employees.employee_role` (target currently has `id, facility_id, profile_id, is_active, created_at, updated_at`) | `/v1/admin/staff` (`400`) | **P1** |
| **TABLE MISSING (`PGRST205`)** | 11 tables: `offers`, `offer_redemptions`, `package_subscriptions`, `package_usage`, `referrals`, `loyalty_point_transactions`, `admin_growth_settings`, `admin_catalogue_audit`, `admin_growth_audit`, `admin_staff_action_audit`, `financial_audit_logs` *(plus `admin_activity_logs` for staff audit writes)* | `/v1/admin/catalogue`, `/v1/admin/growth`, `/v1/admin/analytics/report`, `/v1/admin/analytics/audit` | **P1** |
| **MISSING RUNTIME CONFIG DATA** | `public.checkout_pricing_policies` has `0` rows on target; `AdminCatalogueService.overview()` line 53 throws `400` when `!policies.data` | `/v1/admin/catalogue` (`400`) | **P1** |
| **BACKEND ERROR MISCLASSIFICATION** | `AdminCatalogueService`, `StaffService`, and `AdminGrowthService` return `400 Bad Request` on `PGRST205`/`42703` schema errors; `AnalyticsReportsService.rows()` throws `503` without logging underlying `error.code`/`error.message` | All 6 endpoints | **P2** |

---

## 5. Minimal Proposed SQL Corrections (Schema-Only — DO NOT EXECUTE YET)

A separate reviewable migration (`PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql`, to be generated upon owner approval) should:
1. **Add missing columns to existing target tables (non-destructive `ADD COLUMN IF NOT EXISTS`)**:
   - `ALTER TABLE public.facilities ADD COLUMN IF NOT EXISTS latitude numeric(10,7), ADD COLUMN IF NOT EXISTS longitude numeric(10,7);` *(optionally backfill `latitude`/`longitude` from `ST_Y(location::geometry)` / `ST_X(location::geometry)` where `location IS NOT NULL` and `latitude IS NULL`)*.
   - `ALTER TABLE public.facility_employees ADD COLUMN IF NOT EXISTS employee_role text NOT NULL DEFAULT 'facility_employee';`
2. **Create the 11 (+1) missing empty tables** in FK-safe order using exact live source (`snvfpzjovkjjdslgmwjy`) column definitions, with `ENABLE ROW LEVEL SECURITY`, baseline `admin_manage_<table>` policies (`public.is_admin_or_manager()`), zero `anon` grants, and key indexes:
   - `offers` → `offer_redemptions`
   - `package_subscriptions` → `package_usage`
   - `referrals`
   - `loyalty_point_transactions`
   - `admin_growth_settings`
   - `admin_catalogue_audit`, `admin_growth_audit`, `admin_staff_action_audit`, `financial_audit_logs`, `admin_activity_logs`
3. **Reload PostgREST schema cache**: `NOTIFY pgrst, 'reload schema';`.
4. **Separate Decision for `checkout_pricing_policies` (Data)**:
   - Because 2 of 3 source `checkout_pricing_policies` rows reference `profiles(id)` via `created_by`, either:
     - **(Option A — Preferred before Stage 2)**: Insert/migrate the 1 source row with `created_by IS NULL` (or a reviewed initial active policy row with `created_by = NULL`) once approved by owner, **OR**
     - **(Option B — Wait for Stage 2R)**: Migrate all 3 source rows after `auth.users` + `profiles` are migrated, and update `AdminCatalogueService.overview()` to return `policy: null` (or default) instead of `400` when `checkout_pricing_policies` is empty.

---

## 6. Required Backend Code Corrections (Optional Hardening — Pending Approval)

1. **`admin-catalogue.service.ts`**, **`staff.service.ts`**, **`admin-growth.service.ts`**: Add `Logger` and classify schema/infrastructure errors (`PGRST205`, `42P01`, `42703`, `08*`, `57*`) as `503 ServiceUnavailableException` instead of `400 BadRequestException`.
2. **`analytics-reports.service.ts`**: Log `error.code` and `error.message` in `rows()` line 54 before throwing `ServiceUnavailableException`.
3. **`admin-catalogue.service.ts:53-59`**: Decide whether an empty `checkout_pricing_policies` table should return `policy: null` or require a seeded row before cutover.

---

## 7. Safe Execution Order (Once Approved)

1. Owner reviews and approves generation of `PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql` (schema-only) + `checkout_pricing_policies` decision (Option A vs B).
2. Owner manually executes `PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql` in `ifnunfozygojtuiscrmd` SQL Editor.
3. Owner runs the read-only verification queries (Section 8 below) to confirm all 2 columns and 12 tables exist with `rls_enabled = true` and `0` operational rows.
4. Apply optional backend error-logging/classification hardening + run builds & tests.
5. Re-test all 6 endpoints locally against `ifnunfozygojtuiscrmd` and confirm `200 OK` on every endpoint.

---

## 8. Read-Only Verification Queries (For Target `ifnunfozygojtuiscrmd` After SQL Execution)

```sql
-- 1. Verify missing columns on facilities and facility_employees
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'facilities' AND column_name IN ('latitude', 'longitude'))
    OR (table_name = 'facility_employees' AND column_name = 'employee_role')
  )
ORDER BY table_name, column_name;

-- 2. Verify all 12 tables exist with RLS enabled and anon revoked
WITH expected(tbl) AS (
  VALUES
    ('offers'),('offer_redemptions'),('package_subscriptions'),('package_usage'),
    ('referrals'),('loyalty_point_transactions'),('admin_growth_settings'),
    ('admin_catalogue_audit'),('admin_growth_audit'),('admin_staff_action_audit'),
    ('financial_audit_logs'),('admin_activity_logs')
)
SELECT
  e.tbl AS table_name,
  (c.oid IS NOT NULL) AS table_exists,
  COALESCE(c.relrowsecurity, false) AS rls_enabled,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('anon', c.oid, 'SELECT') ELSE false END AS anon_can_select
FROM expected e
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = e.tbl AND c.relkind = 'r'
ORDER BY e.tbl;

-- 3. Verify checkout_pricing_policies row count
SELECT COUNT(*) AS checkout_pricing_policies_count FROM public.checkout_pricing_policies;
```
