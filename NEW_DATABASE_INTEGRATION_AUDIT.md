# Bright & White — New Supabase Database Integration Audit

- **Date**: 2026-11-28
- **Target (New) Supabase Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Old (Source) Supabase Project**: `snvfpzjovkjjdslgmwjy` (`https://snvfpzjovkjjdslgmwjy.supabase.co`)
- **Audit Mode**: **STRICTLY READ-ONLY** — Zero code changes, zero database writes, zero DDL executed, zero secrets printed.

---

## 1. Executive Summary

All four failing admin dashboard endpoints (`503` on `/v1/admin/analytics/dashboard` and `400` on `/v1/admin/issues`, `/v1/admin/facilities`, `/v1/admin/assignments`) share a **single primary root cause**:

- The new Supabase database (`ifnunfozygojtuiscrmd`) currently contains **only 21 application tables** (+ 3 PostGIS relations = 24 total in `public`). **None of the operational tables (`orders`, `customer_order_claims`, `refund_requests`, `payment_orders`, `payment_transactions`, `driver_assignments`, `facility_order_operations`, `facility_intake_discrepancies`, `facility_qc_decisions`, `facility_packings`, `facility_machines`) or the 5 admin analytics views (`admin_revenue_analytics`, `admin_order_analytics`, `admin_driver_performance`, `admin_facility_performance`, `admin_machine_utilization`) exist in `ifnunfozygojtuiscrmd` yet.**
- Every failing query returns PostgREST **`HTTP 404` / `PGRST205` (`Could not find the table 'public.<name>' in the schema cache`)**, which the backend services catch and misclassify as **`503 Service Unavailable`** (analytics) or **`400 Bad Request`** (issues, facilities, assignments). None of the `400` errors are request-validation failures, and none are caused by RLS or authentication.
- `GET /notifications` returns **`200 OK`** because `public.notifications` **is** one of the 21 tables provisioned on `ifnunfozygojtuiscrmd`.
- Three secondary findings were also confirmed:
  1. **P0 — Frontend/Backend Supabase Project Mismatch**: `backend/.env` points to `ifnunfozygojtuiscrmd`, whereas `mobile/.env` still points to the old project `snvfpzjovkjjdslgmwjy`.
  2. **P2 — Repeated `GET /notifications` (`3/5s`)**: Concurrent calls from `useNotificationBadge` (`mobile/App.tsx:594`) and `useAdminUpdateIndicators` (`AdminDashboardScreen.tsx:119` → `adminUpdateIndicators.ts:371`), compounded by an inline render function in `App.tsx:1424` and zero in-flight deduplication in `notificationsApi.ts:73`.
  3. **P3 — `aria-hidden` Focus Warning**: React Navigation (`createNativeStackNavigator`) / React Native Web `<Modal>` applies `aria-hidden="true"` to background containers while a descendant button/input retains `document.activeElement` focus on Web.

---

## 2. Active Database Connection Verification

| Component | Env File | Configured Supabase URL | Project Ref | Key Presence (Values Redacted) | Match Intended New DB? | Severity |
|---|---|---|---|---|---|---|
| **NestJS Backend** | `backend/.env` | `https://ifnunfozygojtuiscrmd.supabase.co` | `ifnunfozygojtuiscrmd` | `SUPABASE_PUBLISHABLE_KEY`/`ANON_KEY`: Present (non-JWT); `SUPABASE_SECRET_KEY`/`SERVICE_ROLE_KEY`: Present (non-JWT) | **YES** (live OpenAPI HTTP `200`, 24 relations) | OK |
| **Mobile / Web Frontend** | `mobile/.env` | `https://snvfpzjovkjjdslgmwjy.supabase.co` | `snvfpzjovkjjdslgmwjy` (**OLD**) | `BW_SUPABASE_ANON_KEY`: Present; Service-role key: **Absent (`False`)** | **NO — MISMATCH** | **P0** |

- **Backend client verification (`backend/src/modules/supabase/supabase.service.ts:18-54`)**: Loads `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY ?? SUPABASE_ANON_KEY` for `this.client`, and `SUPABASE_SECRET_KEY ?? SUPABASE_SERVICE_ROLE_KEY` for `this.admin`. Live read-only probe confirmed `this.admin` connects directly to `https://ifnunfozygojtuiscrmd.supabase.co`.

---

## 3. Endpoint-by-Endpoint Investigation

### 3.1 `GET /v1/admin/analytics/dashboard` → `503 Service Unavailable` (**P1**)
- **Frontend**: `AdminDashboardScreen.tsx:130` → `getAdminDashboard()` (`mobile/src/services/adminDashboardApi.ts:53-57`)
- **Route / Controller**: `AnalyticsController.dashboard()` (`backend/src/modules/analytics/analytics.controller.ts:6-15`)
- **Auth / RBAC**: Global `SupabaseAuthGuard` + `@UseGuards(RolesGuard)` + `@Roles('admin')` (passed)
- **Service / Query**: `AnalyticsService.dashboard()` (`backend/src/modules/analytics/analytics.service.ts:4-22`) queries 5 views via `this.supabase.admin.from(view).select('*')`:
  - `admin_revenue_analytics`, `admin_order_analytics`, `admin_driver_performance`, `admin_facility_performance`, `admin_machine_utilization`
- **Filters / Validation**: None.
- **Root Cause**: All 5 views are **missing** on `ifnunfozygojtuiscrmd` (`PGRST205`). Line 19 catches `if (error)` and throws `ServiceUnavailableException('Admin dashboard unavailable')` (`503`).

### 3.2 `GET /v1/admin/issues` → `400 Bad Request` (**P1**)
- **Frontend**: `listAdminIssues()` (`mobile/src/services/adminIssuesApi.ts:19`), called by `AdminIssuesScreen` **and** automatically on dashboard mount by `adminUpdateIndicators.ts:389`!
- **Route / Controller**: `AdminIssuesController.overview()` (`backend/src/modules/admin-management/admin-issues.controller.ts:21-26`)
- **Auth / RBAC**: Global `SupabaseAuthGuard` + `@UseGuards(RolesGuard)` + `@Roles('admin')` (passed)
- **Service / Query**: `AdminIssuesService.overview()` (`backend/src/modules/admin-management/admin-issues.service.ts:22-43`) runs 3 parallel queries via `this.supabase.admin`:
  1. `customer_order_claims`
  2. `refund_requests` joining `payment_orders(order_id)` and `payment_transactions(order_id)`
  3. `orders` (`eq('current_status', 'cancelled')`)
- **Filters / Validation**: Zero query parameters or DTO validators on `GET /v1/admin/issues`.
- **Root Cause**: All 3 tables (+ 2 joined payment tables) are **missing** on `ifnunfozygojtuiscrmd` (`PGRST205`). Line 31 converts any DB error into `BadRequestException('Unable to load customer issues')` (`400`).

### 3.3 `GET /v1/admin/facilities` → `400 Bad Request` (**P1**)
- **Frontend**: `listAdminFacilities()` (`mobile/src/services/adminFacilityOversightApi.ts:60`)
- **Route / Controller**: `AdminFacilityOversightController.list()` (`backend/src/modules/admin-management/admin-facility-oversight.controller.ts:31-37`)
- **Auth / RBAC**: Global `SupabaseAuthGuard` + `@UseGuards(RolesGuard)` + `@Roles('admin')` (passed)
- **Service / Query**: `AdminFacilityOversightService.list()` → `snapshot()` (`backend/src/modules/admin-management/admin-facility-oversight.service.ts:32-45`) queries **9 tables** via `this.supabase.admin`:
  - **Present (`200`)**: `facilities` (1 row), `facility_employees` (0 rows), `profiles` (1 row)
  - **Missing (`404 PGRST205`)**: `orders`, `facility_order_operations`, `facility_intake_discrepancies`, `facility_qc_decisions`, `facility_packings`, `facility_machines`
- **Filters / Validation**: Zero query parameters or DTO validators on `GET /v1/admin/facilities`.
- **Root Cause**: 6 operational facility/order tables are **missing** on `ifnunfozygojtuiscrmd`. `rows()` line 25 throws `BadRequestException('Unable to load Facility ${table}')` (`400`).

### 3.4 `GET /v1/admin/assignments` → `400 Bad Request` (**P1**)
- **Frontend**: `listAdminAssignments()` (`mobile/src/services/adminAssignmentsApi.ts:9`)
- **Route / Controller**: `AdminAssignmentsController.overview()` (`backend/src/modules/admin-management/admin-assignments.controller.ts:13-18`)
- **Auth / RBAC**: Global `SupabaseAuthGuard` + `@UseGuards(RolesGuard)` + `@Roles('admin')` (passed)
- **Service / Query**: `AdminAssignmentsService.overview()` (`backend/src/modules/admin-management/admin-assignments.service.ts:13-47`) queries **3 tables**:
  - **Present (`200`)**: `drivers` joining `profiles(full_name,is_active)` (0 rows)
  - **Missing (`404 PGRST205`)**: `orders`, `driver_assignments`
- **Filters / Validation**: Zero query parameters or DTO validators on `GET /v1/admin/assignments`.
- **Root Cause**: `orders` and `driver_assignments` are **missing** on `ifnunfozygojtuiscrmd`. Line 26 throws `BadRequestException('Unable to load assignment operations')` (`400`).

### 3.5 `GET /notifications` → `200 OK`
- **Frontend**: `getNotifications()` (`mobile/src/services/notificationsApi.ts:73-83`)
- **Route / Controller**: `NotificationsController.list()` (`backend/src/modules/notifications/notifications.controller.ts:22-24,91-94`, `@UseGuards(SupabaseAuthGuard)`)
- **Service / Query**: `NotificationsService.list()` (`backend/src/modules/notifications/notifications.service.ts:104-116`) queries `public.notifications` via `this.supabase.admin`.
- **Result**: `public.notifications` exists on `ifnunfozygojtuiscrmd` (`200 OK`, `0` rows).

---

## 4. Exact Errors Returned by Supabase (`ifnunfozygojtuiscrmd`)

Captured via read-only live REST probes against `https://ifnunfozygojtuiscrmd.supabase.co/rest/v1/`:

| Endpoint | Queried Object | HTTP Status | Supabase Error Code | Exact Supabase Error Message |
|---|---|---:|---|---|
| `/v1/admin/analytics/dashboard` | `public.admin_revenue_analytics` | `404` | `PGRST205` | `Could not find the table 'public.admin_revenue_analytics' in the schema cache` |
| `/v1/admin/analytics/dashboard` | `public.admin_order_analytics` | `404` | `PGRST205` | `Could not find the table 'public.admin_order_analytics' in the schema cache` |
| `/v1/admin/analytics/dashboard` | `public.admin_driver_performance` | `404` | `PGRST205` | `Could not find the table 'public.admin_driver_performance' in the schema cache` |
| `/v1/admin/analytics/dashboard` | `public.admin_facility_performance` | `404` | `PGRST205` | `Could not find the table 'public.admin_facility_performance' in the schema cache` |
| `/v1/admin/analytics/dashboard` | `public.admin_machine_utilization` | `404` | `PGRST205` | `Could not find the table 'public.admin_machine_utilization' in the schema cache` |
| `/v1/admin/issues` | `public.customer_order_claims` | `404` | `PGRST205` | `Could not find the table 'public.customer_order_claims' in the schema cache` |
| `/v1/admin/issues` | `public.refund_requests` (+ `payment_orders`, `payment_transactions`) | `404` | `PGRST205` | `Could not find the table 'public.refund_requests' in the schema cache` |
| `/v1/admin/issues` | `public.orders` | `404` | `PGRST205` | `Could not find the table 'public.orders' in the schema cache` |
| `/v1/admin/facilities` | `public.orders` | `404` | `PGRST205` | `Could not find the table 'public.orders' in the schema cache` |
| `/v1/admin/facilities` | `public.facility_order_operations` | `404` | `PGRST205` | `Could not find the table 'public.facility_order_operations' in the schema cache` |
| `/v1/admin/facilities` | `public.facility_intake_discrepancies` | `404` | `PGRST205` | `Could not find the table 'public.facility_intake_discrepancies' in the schema cache` |
| `/v1/admin/facilities` | `public.facility_qc_decisions` | `404` | `PGRST205` | `Could not find the table 'public.facility_qc_decisions' in the schema cache` |
| `/v1/admin/facilities` | `public.facility_packings` | `404` | `PGRST205` | `Could not find the table 'public.facility_packings' in the schema cache` |
| `/v1/admin/facilities` | `public.facility_machines` | `404` | `PGRST205` | `Could not find the table 'public.facility_machines' in the schema cache` |
| `/v1/admin/assignments` | `public.orders` | `404` | `PGRST205` | `Could not find the table 'public.orders' in the schema cache` |
| `/v1/admin/assignments` | `public.driver_assignments` | `404` | `PGRST205` | `Could not find the table 'public.driver_assignments' in the schema cache` |

---

## 5 & 6. Missing Tables, Views, Columns & Migration Dependency Map

**Key Distinction**: The failures are caused by **MISSING SCHEMA (empty operational tables & analytics views not yet created on `ifnunfozygojtuiscrmd`)**, **NOT** by missing operational data! All operational tables are **legitimately empty (0 rows)** on the new database and will return clean empty arrays/zeros once their schemas and views exist.

| Required Object | Type | Exists on `ifnunfozygojtuiscrmd`? | Data Required? | Current Rows | Required By Endpoint(s) | Included in Initial 21-Table Setup? | Severity |
|---|---|---|---|---:|---|---|---|
| `public.facilities` | Table | **YES** | Yes (1 row) | `1` | Facilities, Analytics | Yes | OK |
| `public.facility_employees` | Table | **YES** | Yes (Stage 2) | `0` | Facilities | Yes | OK (data pending Auth) |
| `public.profiles` | Table | **YES** | Yes (Stage 2) | `1` | Facilities, Assignments, Auth | Yes | OK (data pending Auth) |
| `public.drivers` | Table | **YES** | Yes (Stage 2) | `0` | Assignments, Analytics | Yes | OK (data pending Auth) |
| `public.notifications` | Table | **YES** | No (empty OK) | `0` | Notifications | Yes | OK |
| `public.orders` | Table | **NO** | No (empty OK) | N/A | Analytics, Issues, Facilities, Assignments | **NO** | **P1** |
| `public.customers` | Table | **NO** | No (empty OK) | N/A | Issues detail, Orders FK | **NO** | **P1** |
| `public.customer_addresses` | Table | **NO** | No (empty OK) | N/A | Orders FK | **NO** | **P1** |
| `public.order_items` | Table | **NO** | No (empty OK) | N/A | Orders, Analytics | **NO** | **P1** |
| `public.order_status_history` | Table | **NO** | No (empty OK) | N/A | Issues detail | **NO** | **P1** |
| `public.customer_order_claims` | Table | **NO** | No (empty OK) | N/A | Issues | **NO** | **P1** |
| `public.customer_claim_photos` | Table | **NO** | No (empty OK) | N/A | Issues detail | **NO** | **P1** |
| `public.payment_orders` | Table | **NO** | No (empty OK) | N/A | Issues, Analytics | **NO** | **P1** |
| `public.payment_transactions` | Table | **NO** | No (empty OK) | N/A | Issues, Analytics | **NO** | **P1** |
| `public.refund_requests` | Table | **NO** | No (empty OK) | N/A | Issues | **NO** | **P1** |
| `public.admin_issue_decision_audit` | Table | **NO** | No (empty OK) | N/A | Issues detail | **NO** | **P1** |
| `public.driver_assignments` | Table | **NO** | No (empty OK) | N/A | Assignments, Analytics | **NO** | **P1** |
| `public.admin_assignment_audit` | Table | **NO** | No (empty OK) | N/A | Assignments detail | **NO** | **P1** |
| `public.driver_trip_locations` | Table | **NO** | No (empty OK) | N/A | Assignments detail | **NO** | **P1** |
| `public.facility_order_operations` | Table | **NO** | No (empty OK) | N/A | Facilities, Analytics | **NO** | **P1** |
| `public.facility_intake_discrepancies` | Table | **NO** | No (empty OK) | N/A | Facilities | **NO** | **P1** |
| `public.facility_qc_decisions` | Table | **NO** | No (empty OK) | N/A | Facilities | **NO** | **P1** |
| `public.facility_packings` | Table | **NO** | No (empty OK) | N/A | Facilities | **NO** | **P1** |
| `public.facility_machines` | Table | **NO** | No (empty OK) | N/A | Facilities, Analytics | **NO** | **P1** |
| `public.facility_service_pincodes` | Table | **NO** | No (empty OK) | N/A | Facilities (`listLocations` catches fallback) | **NO** | **P2** |
| `public.admin_revenue_analytics` | View | **NO** | No (derived) | N/A | Analytics Dashboard | **NO** | **P1** |
| `public.admin_order_analytics` | View | **NO** | No (derived) | N/A | Analytics Dashboard | **NO** | **P1** |
| `public.admin_driver_performance` | View | **NO** | No (derived) | N/A | Analytics Dashboard | **NO** | **P1** |
| `public.admin_facility_performance` | View | **NO** | No (derived) | N/A | Analytics Dashboard | **NO** | **P1** |
| `public.admin_machine_utilization` | View | **NO** | No (derived) | N/A | Analytics Dashboard | **NO** | **P1** |
| `public.device_tokens` & `public.notification_delivery_attempts` | Tables | **NO** | No (empty OK) | N/A | Notifications push dispatch & device registration | **NO** | **P1** |

- **Also Missing**: The operational enums (`assignment_status`, `assignment_type`, `facility_operation_status`, `machine_status`, `payment_method`, `refund_status`, `damage_report_status`, `missing_item_report_status`, `processing_batch_status`), operational RLS policies, indexes, triggers, and backend RPCs (e.g., `admin_assign_driver_atomic`, `create_driver_assignment_atomic`, etc.) required when admin/operational actions are executed.

---

## 7. RLS and Authorization Findings

- **Admin Auth & RBAC Working**: `SupabaseAuthGuard` (`backend/src/common/guards/supabase-auth.guard.ts`) validates the Bearer token via `this.supabase.client.auth.getUser(accessToken)` and resolves `roles` from `public.profile_roles` + `public.roles`; `RolesGuard` (`roles.guard.ts`) checks `@Roles('admin')`. Because all 4 endpoints reach their service layer (returning `503`/`400` instead of `401`/`403`) and `GET /notifications` returns `200 OK`, admin authentication and RBAC are functioning on the new database.
- **RLS Not Blocking**: All 5 backend services query via `this.supabase.admin` (trusted server-side `SUPABASE_SECRET_KEY`), which intentionally bypasses RLS after NestJS guard authorization.
- **Security Checks Passed**: No service-role key is exposed in `mobile/.env` (`HAS_SERVICE_OR_SECRET=False`); RLS remains enabled on all 21 existing target tables.
- **Requirement for New Operational Tables**: When creating the missing operational tables on `ifnunfozygojtuiscrmd`, **enable RLS and apply their corresponding policies** from the source schema baseline — never leave operational tables with RLS disabled.

---

## 8. Frontend Request Duplication Findings (**P2**)

Diagnostic observed:
```text
[API_DIAGNOSTIC] Repeated request: route="/notifications" method="GET" caller="notificationsApi.ts:44:23" frequency=3/5s duration=215ms status=200
```

**Exact Root Causes (3 compounding factors)**:
1. **Two independent mount hooks call `GET /notifications` simultaneously**:
   - `mobile/App.tsx:594` mounts `useNotificationBadge(accessToken, ...)` globally → calls `refreshUnreadNotificationsCount(accessToken)` → `getNotifications(accessToken)` (`useNotificationBadge.ts:37-41`, plus `AppState` `'active'` listener at lines `44-56`).
   - `mobile/src/screens/AdminDashboardScreen.tsx:119` mounts `useAdminUpdateIndicators(accessToken, !!accessToken)` → calls `syncUnreadNotifications()` → **independently calls `getNotifications(accessToken)`** (`adminUpdateIndicators.ts:371`) + `listAdminIssues(accessToken)` (`adminUpdateIndicators.ts:389`).
2. **Inline render callback in `Stack.Screen` (`mobile/App.tsx:1424`)**:
   - `{() => <AdminDashboardScreen accessToken={accessToken} onLogout={logout} ... />}` causes React Navigation to remount `AdminDashboardScreen` on parent re-renders, re-triggering `useAdminUpdateIndicators` and `load()`.
3. **Zero in-flight deduplication or short TTL cache in `mobile/src/services/notificationsApi.ts:73-83`**:
   - Concurrent calls to `getNotifications(accessToken)` / `refreshUnreadNotificationsCount(accessToken)` each dispatch a separate HTTP `GET /notifications` request instead of sharing one in-flight promise + short (e.g. 2–3s) freshness window.

---

## 9. Accessibility Warning Findings (**P3**)

Warning observed:
```text
Blocked aria-hidden on an element because its descendant retained focus.
```

- **Exact Root Cause**: On Web (Expo Web / React Native Web), `@react-navigation/native-stack` (`mobile/App.tsx:44`) and React Native Web `<Modal>` components (23 instances across `mobile/src/`) set `aria-hidden="true"` on the inactive background screen/container while the previously clicked `<TouchableOpacity>` / `<button>` or `<TextInput>` inside that container still holds `document.activeElement` focus.
- **Confirmed Unrelated to Database Errors**: This is a pure Web DOM focus-management warning and has zero impact on API status codes.
- **Recommended Fix**: On Web (`Platform.OS === 'web'`), blur `document.activeElement` (when it is an `HTMLElement`) inside `NavigationContainer`'s `onStateChange` handler in `mobile/App.tsx` and in a shared modal-open focus guard, so focus leaves the background subtree before `aria-hidden="true"` is applied.

---

## 10. Root Cause Classification

| ID | Issue | Root Cause Category | Severity |
|---|---|---|---|
| **RC-1** | `mobile/.env` points to old Supabase project `snvfpzjovkjjdslgmwjy` while `backend/.env` points to new project `ifnunfozygojtuiscrmd` | Environment / Project Mismatch | **P0** |
| **RC-2** | Missing empty operational tables (`orders`, `customers`, `customer_order_claims`, `refund_requests`, `payment_orders`, `payment_transactions`, `driver_assignments`, `facility_*`, `device_tokens`, `notification_delivery_attempts`) + 5 `admin_*` analytics views on `ifnunfozygojtuiscrmd` (`PGRST205`) | Incomplete Target Schema Provisioning | **P1** |
| **RC-3** | Backend services convert PostgreSQL/PostgREST schema errors (`PGRST205`) into misleading `400 Bad Request` (`issues`, `facilities`, `assignments`) or opaque `503` without logging the underlying error (`analytics`) | Backend Error Handling / Observability | **P2** |
| **RC-4** | Concurrent `GET /notifications` calls (`3/5s`) from `useNotificationBadge` + `useAdminUpdateIndicators` + inline `Stack.Screen` remount without in-flight deduplication | Frontend Request Duplication | **P2** |
| **RC-5** | Background screen/modal element retains `document.activeElement` focus when `aria-hidden="true"` is applied on Web | Web Accessibility / Focus Management | **P3** |

---

## 11. Prioritized Remediation Plan (Awaiting Approval Before Editing)

1. **Step 1 (P0 — Environment Alignment)**: Update `mobile/.env` `BW_SUPABASE_URL` (and `BW_SUPABASE_ANON_KEY`) to `https://ifnunfozygojtuiscrmd.supabase.co` so frontend Realtime/Auth and backend point to the same new Supabase project.
2. **Step 2 (P1 — Database Schema Provisioning — Schema Only, Zero Operational Data)**: Generate a reviewed, non-destructive, schema-only SQL migration (derived from the exact live source schema / `backend/supabase/migrations/`) to create the missing operational tables (empty, 0 rows), enums, foreign keys, indexes, RLS policies, and the **5 `admin_*` analytics views** on `ifnunfozygojtuiscrmd`, followed by `NOTIFY pgrst, 'reload schema';`.
3. **Step 3 (P2 — Backend Error Logging & Classification)**: In `analytics.service.ts`, `admin-issues.service.ts`, `admin-facility-oversight.service.ts`, and `admin-assignments.service.ts`, log the underlying Supabase error code/message (`error.code`, `error.message`) and map schema/infrastructure errors (`PGRST205`, `42P01`, `5xx`) to `503 ServiceUnavailableException` rather than misreporting them as `400 Bad Request` (preserving genuine client `400` validation errors and never returning fake data).
4. **Step 4 (P2 — Deduplicate `GET /notifications`)**: Add in-flight promise deduplication + a short (e.g., 2.5s) coalescing window in `mobile/src/services/notificationsApi.ts` (`getNotifications` / `refreshUnreadNotificationsCount`), share the fetched notification list between `useNotificationBadge` and `useAdminUpdateIndicators`, and avoid remounting `AdminDashboardScreen` via inline `Stack.Screen` children where safe.
5. **Step 5 (P3 — Web `aria-hidden` Focus Fix)**: Add a clean Web-only active-element blur guard on `NavigationContainer` state transitions in `mobile/App.tsx` (and modal open transitions) so no focused descendant remains inside an `aria-hidden="true"` container.

---

## 12. SQL Corrections Required (Schema-Only — Not Yet Executed)

A separate, reviewable, idempotent schema-only SQL migration for `ifnunfozygojtuiscrmd` must provision (with **0 operational rows** and **RLS enabled**):
1. Missing operational enum types (`assignment_status`, `assignment_type`, `facility_operation_status`, `machine_status`, `payment_method`, `refund_status`, `damage_report_status`, `missing_item_report_status`, `processing_batch_status`).
2. Missing operational empty tables (in FK order): `customers`, `customer_addresses`, `orders`, `order_items`, `order_status_history`, `payment_orders`, `payment_transactions`, `payment_webhook_events`, `refund_requests`, `customer_order_claims`, `customer_claim_photos`, `admin_issue_decision_audit`, `driver_assignments`, `admin_assignment_audit`, `driver_trip_locations`, `facility_machines`, `facility_order_operations`, `facility_intake_discrepancies`, `facility_qc_decisions`, `facility_packings`, `facility_service_pincodes`, `device_tokens`, `notification_delivery_attempts`.
3. All **5 admin analytics views**: `admin_revenue_analytics`, `admin_order_analytics`, `admin_driver_performance`, `admin_facility_performance`, `admin_machine_utilization`.
4. Associated indexes, RLS enablement, RLS policies, and `NOTIFY pgrst, 'reload schema';`.

---

## 13. Files That Need Code Changes (Pending Owner Approval)

| File | Purpose | Severity |
|---|---|---|
| `mobile/.env` *(owner-updated locally)* | Align `BW_SUPABASE_URL` & anon key to `ifnunfozygojtuiscrmd` | **P0** |
| New reviewable SQL migration file (e.g., `docs/migration/phase-3c/PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql`) | Provision missing empty operational tables, enums, RLS policies, and 5 analytics views on `ifnunfozygojtuiscrmd` | **P1** |
| `backend/src/modules/analytics/analytics.service.ts` | Log underlying Supabase error before throwing `503` | **P2** |
| `backend/src/modules/admin-management/admin-issues.service.ts` | Log Supabase error and avoid misclassifying `PGRST205`/`42P01` as `400` | **P2** |
| `backend/src/modules/admin-management/admin-facility-oversight.service.ts` | Avoid misclassifying `PGRST205`/`42P01` as `400` | **P2** |
| `backend/src/modules/admin-management/admin-assignments.service.ts` | Log Supabase error and avoid misclassifying `PGRST205`/`42P01` as `400` | **P2** |
| `mobile/src/services/notificationsApi.ts` | Add in-flight request deduplication & short coalescing TTL for `getNotifications()` | **P2** |
| `mobile/App.tsx` | Web `aria-hidden` focus blur on navigation state change + prevent unnecessary `AdminDashboardScreen` remounts | **P3** |

---

## 14. Verification Plan (Post-Fix)

1. **Database Schema Verification**: Re-run read-only OpenAPI & query probe against `ifnunfozygojtuiscrmd`; confirm HTTP `200` on all 5 analytics views and all operational tables (`0` `PGRST205` errors, RLS enabled on every table).
2. **Endpoint Verification (Authenticated Admin)**:
   - `GET /v1/admin/analytics/dashboard` → `200 OK` (5 real view payloads, zero hardcoded/fake data).
   - `GET /v1/admin/issues` → `200 OK` (`{ claims: [], refunds: [], cancellations: [] }` on empty new DB).
   - `GET /v1/admin/facilities` → `200 OK` (real facility list with 0 active orders).
   - `GET /v1/admin/assignments` → `200 OK` (`{ jobs: [], drivers: [...], staleAfterMinutes: 30 }`).
   - `GET /notifications` → `200 OK` with **no** `[API_DIAGNOSTIC] Repeated request` warning (`<= 1` call per mount).
3. **Accessibility Verification**: Navigate between Login, Admin Dashboard, Issues, Facilities, and Assignments on Web and open/close modals; confirm zero `Blocked aria-hidden on an element because its descendant retained focus` browser warnings.
4. **Build & Test Verification**: Run backend build + unit tests (`npm run build`, relevant Jest specs) and mobile TypeScript/unit tests (`notificationsApi.test.ts`, `adminDashboardApi.test.ts`, `adminIssuesApi.test.ts`, `adminAssignmentsApi.test.ts`).

---

## 15. Remediation Implementation Status (2026-11-28)

- **Overall Status**: **`PENDING MANUAL SQL EXECUTION & LIVE TARGET VERIFICATION`** *(Database issue is **NOT** claimed resolved until the owner manually executes `PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql` in `ifnunfozygojtuiscrmd` and verifies all 4 admin endpoints.)*
- **Completed**:
  - **P0 (`mobile/.env`)**: Updated `BW_SUPABASE_URL` and `BW_SUPABASE_ANON_KEY` to `https://ifnunfozygojtuiscrmd.supabase.co` (zero service-role keys copied).
  - **P1 (Reviewable SQL Prepared)**: Created [PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_3_OPERATIONAL_SCHEMA_AND_VIEWS.sql) (24 FK-ordered empty operational tables, 6 enums, 12 indexes, RLS enabled + baseline admin policies, 5 `admin_*` analytics views, `NOTIFY pgrst, 'reload schema';`). Not executed automatically.
  - **P2 (Backend Error Classification)**: Updated `analytics.service.ts`, `admin-issues.service.ts`, `admin-facility-oversight.service.ts`, and `admin-assignments.service.ts` to log Supabase error codes/messages and return `503 ServiceUnavailableException` for schema/infrastructure errors (`PGRST205`, `42P01`, `42703`, `08*`, `57*`).
  - **P2 (Notification Deduplication)**: Added in-flight promise deduplication + 2.5s coalescing cache in `mobile/src/services/notificationsApi.ts` with cache invalidation on read mutations and a new unit test.
  - **P3 (Web Accessibility Focus)**: Added Web-only `document.activeElement.blur()` on `NavigationContainer` `onStateChange` in `mobile/App.tsx`.
  - **Builds & Tests**: Backend production build (`nest build`) passed; all 5 backend admin/analytics Jest suites passed (23/23 tests); all 4 mobile Jest suites passed (15/15 tests); mobile `tsc --noEmit` passed (`0` errors).
- See full details and manual execution instructions in [PHASE_3C_3_VERIFICATION_REPORT.md](file:///D:/techyArts/B-W/PHASE_3C_3_VERIFICATION_REPORT.md).

