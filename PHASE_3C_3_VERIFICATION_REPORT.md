# Bright & White — Phase 3C.3 Operational Schema & Integration Verification Report

- **Date**: 2026-11-28
- **Target Supabase Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Source Reference Project**: `snvfpzjovkjjdslgmwjy`
- **Status**: **`CODE & SQL PREPARED — PENDING MANUAL SQL EXECUTION & LIVE ENDPOINT VERIFICATION`**
- **Important**: The database integration issue is **NOT** resolved until the project owner manually reviews and executes `docs/migration/phase-3c/PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql` in the `ifnunfozygojtuiscrmd` SQL Editor and confirms all 4 admin endpoints return `200 OK`.

---

## 1. Exact Tables, Enums & Views Included in `PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql`

Generated file: [PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql) *(687 lines, schema-only, `0` data inserts, `0` destructive DDL, `0` `auth.*`/`storage.*` modifications, RLS enabled on every table).*

### A. Missing Operational Enum Types (7 enums)
1. `public.assignment_status`
2. `public.assignment_type`
3. `public.facility_operation_status`
4. `public.machine_status`
5. `public.payment_method`
6. `public.payment_status` *(added during pre-execution SQL audit)*
7. `public.refund_status`

### B. Empty Operational Tables in FK-Safe Creation Order (24 tables)
1. `public.customers`
2. `public.customer_addresses`
3. `public.orders`
4. `public.driver_assignments`
5. `public.admin_assignment_audit`
6. `public.order_items`
7. `public.customer_order_claims`
8. `public.payment_orders`
9. `public.payment_transactions`
10. `public.refund_requests`
11. `public.admin_issue_decision_audit`
12. `public.customer_claim_photos`
13. `public.device_tokens`
14. `public.driver_trip_locations`
15. `public.facility_machines`
16. `public.facility_order_operations`
17. `public.garment_inspections` *(transitive FK parent of `facility_intake_discrepancies`)*
18. `public.facility_intake_discrepancies`
19. `public.facility_packings`
20. `public.facility_qc_decisions`
21. `public.facility_service_pincodes`
22. `public.notification_delivery_attempts`
23. `public.order_status_history`
24. `public.payment_webhook_events`

### C. Admin Analytics Views (5 views — all hardened with `security_invoker = true` & `anon` revoked)
1. `public.admin_revenue_analytics`
2. `public.admin_order_analytics`
3. `public.admin_driver_performance`
4. `public.admin_facility_performance`
5. `public.admin_machine_utilization`

*(Section `7B` applies `ALTER VIEW public.<view> SET (security_invoker = true);` and Section `7C` applies `REVOKE ALL PRIVILEGES ON TABLE ... FROM anon;` to all five views immediately before Section `8` `NOTIFY pgrst, 'reload schema';`.)*

### D. Manual View Privilege Hardening Recorded (Executed & Verified by Project Owner)
- **Execution**: The project owner manually executed `REVOKE ALL PRIVILEGES ON TABLE public.admin_revenue_analytics, public.admin_order_analytics, public.admin_driver_performance, public.admin_facility_performance, public.admin_machine_utilization FROM anon;` directly in target Supabase project `ifnunfozygojtuiscrmd` *(Antigravity did **not** execute any database SQL)*.
- **Owner-Verified Privilege Results (All 5 Views)**:
  - `anon_can_select = false`
  - `authenticated_can_select = true`
  - `service_role_can_select = true`
  - `security_invoker = true` preserved on all 5 views.

---

## 2. Exact Source Migration Files Used as References

Table columns, types, nullability, defaults, PKs, and FKs were cross-checked against live source OpenAPI (`snvfpzjovkjjdslgmwjy`) and these **25** migration files under `backend/supabase/migrations/`:

1. `20260907155337_consolidated_backend_schema.sql`
2. `20260908025252_create_admin_analytics_views.sql` *(views 1–4)*
3. `20260908061134_harden_database_security.sql`
4. `20260908065051_harden_profiles_and_customer_data_rls.sql`
5. `20260908124003_secure_facility_operations.sql`
6. `20260908172541_step_6f_b_profile_employee_status_integrity.sql` *(view 5: `admin_machine_utilization`)*
7. `20260910019000_atomic_payment_provider_lifecycle.sql`
8. `20260912113000_add_order_pickup_schedule.sql`
9. `20260915100000_atomic_customer_cancellation_refunds.sql`
10. `20260915120000_add_customer_order_claims.sql`
11. `20260916010000_add_order_pricing_consent.sql`
12. `20260917090000_add_order_terms_version.sql`
13. `20260918010000_6r_atomic_loyalty_redemption.sql`
14. `20260918140000_6r_minimum_loyalty_redemption.sql`
15. `20260918190000_6u2_order_create_idempotency.sql`
16. `20260918220000_7d_assignment_scoped_driver_gps.sql`
17. `20260920200000_8c_facility_intake_verification.sql`
18. `20260920220000_8d_processing_operator_audit.sql`
19. `20260920230000_8e_qc_rewash_audit.sql`
20. `20260920240000_8f_packing_before_readiness.sql`
21. `20260920241000_8f_packing_audit_order_cleanup.sql`
22. `20260920270000_9d_admin_assignment_operations.sql`
23. `20260920290000_9f_admin_claim_refund_decisions.sql`
24. `20260922120000_production_ready_mobile_features.sql`
25. `20261001160000_pincode_based_serviceability.sql`

---

## 3. Schema Assumptions & Unresolved Dependencies

1. **RLS Policy Scope**: `PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql` enables RLS on all 24 created tables and attaches baseline `admin_manage_<table>` policies (using `public.is_admin_or_manager()`, which already exists on `ifnunfozygojtuiscrmd`). Granular customer/driver/facility self-access RLS policies (for direct client-side queries, if any) should be synced from the full `source_public_schema.sql` `pg_dump` before full customer/driver cutover.
2. **Operational Write RPCs & Triggers**: This migration resolves all read-side Admin Dashboard, Issues, Facilities, Assignments, and Notification Dispatch tables/views. Transactional write RPCs (e.g., `admin_assign_driver_atomic`, `create_driver_assignment_atomic`, `record_captured_payment_atomic`, `change_order_status`) and operational triggers are NOT included in this targeted schema file and must be applied from the full live `pg_dump` baseline (`P0-1`) before executing write mutations on target.
3. **Stage 2 Auth-Dependent Reference Data**: `profiles` (54), `profile_roles` (25), `facility_employees` (1), `drivers` (5), and `checkout_pricing_policies` (3) remain blocked pending approved Auth migration; until then, `drivers` and `facility_employees` remain empty (`0` rows) on target.
4. **Already-Verified Prerequisites**: Assumes the 21 base tables (`profiles`, `facilities`, `drivers`, `services`, `notifications`, etc.) and `public.order_status` enum + `public.is_admin_or_manager()` already exist on `ifnunfozygojtuiscrmd` (verified in our live read-only probe).

---

## 4. Modified & Created Source Files

| File | Change Summary |
|---|---|
| `mobile/.env` | Updated `BW_SUPABASE_URL` and `BW_SUPABASE_ANON_KEY` from old project `snvfpzjovkjjdslgmwjy` to `ifnunfozygojtuiscrmd` (no service-role keys). |
| [PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql) | Created schema-only migration (24 tables, 6 enums, 12 indexes, RLS + policies, 5 analytics views, schema cache reload). |
| [analytics.service.ts](file:///D:/techyArts/B-W/backend/src/modules/analytics/analytics.service.ts) | Added `Logger` to log exact Supabase error code/message before throwing `503 ServiceUnavailableException`. |
| [admin-issues.service.ts](file:///D:/techyArts/B-W/backend/src/modules/admin-management/admin-issues.service.ts) | Added `Logger` + `isSchemaOrInfraError()` (`PGRST205`/`42P01`/`42703`/`08*`/`57*` → `503` instead of `400`). |
| [admin-facility-oversight.service.ts](file:///D:/techyArts/B-W/backend/src/modules/admin-management/admin-facility-oversight.service.ts) | Added `isSchemaOrInfraError()` (`503` instead of `400`, preserving error message contract). |
| [admin-assignments.service.ts](file:///D:/techyArts/B-W/backend/src/modules/admin-management/admin-assignments.service.ts) | Added `Logger` + `isSchemaOrInfraError()` (`503` instead of `400`). |
| [notificationsApi.ts](file:///D:/techyArts/B-W/mobile/src/services/notificationsApi.ts) | Added in-flight promise deduplication + 2.5s coalescing cache for `getNotifications()`, invalidated on read mutations. |
| [notificationsApi.test.ts](file:///D:/techyArts/B-W/mobile/src/services/notificationsApi.test.ts) | Added unit test verifying concurrent/rapid `getNotifications()` calls execute only 1 HTTP request. |
| [App.tsx](file:///D:/techyArts/B-W/mobile/App.tsx) | Added Web-only `document.activeElement.blur()` in `NavigationContainer` `onStateChange` to prevent `aria-hidden` focus warnings. |
| [NEW_DATABASE_INTEGRATION_AUDIT.md](file:///D:/techyArts/B-W/NEW_DATABASE_INTEGRATION_AUDIT.md) | Updated with Section 15 implementation status. |
| [PHASE_3C_3_VERIFICATION_REPORT.md](file:///D:/techyArts/B-W/PHASE_3C_3_VERIFICATION_REPORT.md) | Created this verification report. |

---

## 5. Build & Test Results

| Check | Command | Result | Exit Code |
|---|---|---|---|
| Backend Production Build | `npm run build` (`nest build`) | **PASS** | `0` |
| Backend Admin & Analytics Unit Tests | `npx jest --runInBand analytics admin-issues admin-facility-oversight admin-assignments` | **PASS** (5/5 suites, 23/23 tests) | `0` |
| Mobile Unit Tests | `npm test -- --runInBand notificationsApi.test.ts adminDashboardApi.test.ts adminIssuesApi.test.ts adminAssignmentsApi.test.ts` | **PASS** (4/4 suites, 15/15 tests) | `0` |
| Mobile TypeScript Check | `npx tsc --noEmit` | **PASS** (`0` errors) | `0` |
| Static SQL Safety Check | `PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql` | **PASS** (`hasData: false`, `hasAuthDdl: false`, `0` enum/FK/index/view/overlap defects after pre-execution audit fixes) | `0` |

### Pre-Execution Strict Read-Only SQL Audit Results (All 8 Checks Passed)
1. **`public.order_status`**: Verified on live `ifnunfozygojtuiscrmd` — all 26 enum values match source (`draft`, `pending_payment`, `confirmed`, ..., `completed`, `cancelled`, `pickup_failed`, `delivery_failed`, `on_hold`).
2. **`public.payment_status` & `'pending'`**: Identified missing enum cast defect on `payment_transactions.status` (`DEFAULT 'pending'::public.payment_status`); fixed by adding `public.payment_status` idempotently in Section 2 (`'pending','authorized','paid','failed','cancelled','refunded','partially_refunded'`) and setting `payment_transactions.status text NOT NULL DEFAULT 'pending'`.
3. **`public.notification_status` & `'queued'`**: Verified on live `ifnunfozygojtuiscrmd` — `'queued'` is valid (`queued`, `processing`, `sent`, `delivered`, `read`, `failed`, `cancelled`).
4. **Referenced Existing Tables & FK Columns**: `0` FK defects across all 24 tables against live target OpenAPI (`profiles`, `facilities`, `drivers`, `services`, `notifications`, etc.).
5. **Index Columns**: Identified and fixed `idx_notif_delivery_attempts_notif` (`created_at DESC` → `attempted_at DESC`); `0` remaining index column defects across all 12 indexes.
6. **Five Analytics Views**: `0` missing table or column references across all 5 `CREATE OR REPLACE VIEW` definitions against live target + created tables.
7. **RLS Helper `public.is_admin_or_manager()`**: Verified present on live `ifnunfozygojtuiscrmd` (`has_is_admin_or_manager_rpc: true`, `has_has_role_rpc: true`), returns `boolean` (`SECURITY DEFINER`), compatible with `FOR ALL TO authenticated USING (public.is_admin_or_manager()) WITH CHECK (public.is_admin_or_manager())`.
8. **Existing Object Overlap Check**: `0` of the 24 tables and `0` of the 5 views currently exist on `ifnunfozygojtuiscrmd` (`tableOverlapOnTarget: []`, `viewOverlapOnTarget: []`), so `CREATE TABLE IF NOT EXISTS` / `CREATE OR REPLACE VIEW` cannot leave any pre-existing incompatible object behind.

---

## 6. Manual SQL Execution Instructions (Target: `ifnunfozygojtuiscrmd`)

1. Open Supabase Dashboard → Project **`ifnunfozygojtuiscrmd`** → **SQL Editor**.
2. Open and review [PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql).
3. Execute the script in the Target SQL Editor.
4. Immediately run this read-only post-execution verification query in the Target SQL Editor:
   ```sql
   -- Verify all 5 analytics views exist
   SELECT table_name
   FROM information_schema.views
   WHERE table_schema = 'public'
     AND table_name IN (
       'admin_revenue_analytics','admin_order_analytics',
       'admin_driver_performance','admin_facility_performance',
       'admin_machine_utilization'
     )
   ORDER BY table_name;

   -- Verify all 24 operational tables exist with RLS enabled and 0 rows
   SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
   FROM pg_class c
   JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r'
     AND c.relname IN (
       'customers','customer_addresses','orders','driver_assignments',
       'admin_assignment_audit','order_items','customer_order_claims',
       'payment_orders','payment_transactions','refund_requests',
       'admin_issue_decision_audit','customer_claim_photos','device_tokens',
       'driver_trip_locations','facility_machines','facility_order_operations',
       'garment_inspections','facility_intake_discrepancies','facility_packings',
       'facility_qc_decisions','facility_service_pincodes',
       'notification_delivery_attempts','order_status_history','payment_webhook_events'
     )
   ORDER BY c.relname;
   -- Verify effective privileges and security_invoker=true on all 5 analytics views
   SELECT
     c.relname AS view_name,
     COALESCE('security_invoker=true' = ANY(c.reloptions), false) AS security_invoker_enabled,
     has_table_privilege('anon', c.oid, 'SELECT') AS anon_can_select,
     has_table_privilege('authenticated', c.oid, 'SELECT') AS authenticated_can_select,
     has_table_privilege('service_role', c.oid, 'SELECT') AS service_role_can_select
   FROM pg_class c
   JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'v'
     AND c.relname IN (
       'admin_revenue_analytics','admin_order_analytics',
       'admin_driver_performance','admin_facility_performance',
       'admin_machine_utilization'
     )
   ORDER BY c.relname;
   ```
5. Restart the local backend/frontend dev server so `mobile/.env` and updated backend/mobile code are loaded.

---

## 7. Expected Verification Results (After Manual SQL Execution)

| Endpoint / Check | Expected Result After Executing SQL |
|---|---|
| `GET /v1/admin/analytics/dashboard` | **HTTP `200 OK`** — returns all 5 view entries (`admin_revenue_analytics`, `admin_order_analytics`, `admin_driver_performance`, `admin_facility_performance`, `admin_machine_utilization`) with real empty/baseline rows |
| `GET /v1/admin/issues` | **HTTP `200 OK`** — `{ claims: [], refunds: [], cancellations: [] }` |
| `GET /v1/admin/facilities` | **HTTP `200 OK`** — `{ monitoring: {...}, facilities: [ ...1 real facility with 0 workload... ] }` |
| `GET /v1/admin/assignments` | **HTTP `200 OK`** — `{ jobs: [], drivers: [], staleAfterMinutes: 30 }` |
| `GET /notifications` | **HTTP `200 OK`** — **no** `[API_DIAGNOSTIC] Repeated request` warning (`<= 1` call per mount) |
| Browser Console Accessibility | **Zero** `Blocked aria-hidden on an element because its descendant retained focus` warnings on route transitions |
| Target SQL Checks | `5` views returned, `24` tables returned with `rls_enabled = true` and `0` operational rows |
