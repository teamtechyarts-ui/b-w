# Bright & White — Phase 3A.2: Source Database Data Integrity & Migration Readiness Report

- **Source Project**: `snvfpzjovkjjdslgmwjy`
- **Target Project**: `ifnunfozygojtuiscrmd`
- **Audit Mode**: Strictly read-only (REST/Auth/Storage metadata + local codebase inspection). Zero database mutations, zero data exports, zero PII/UUIDs/secrets exposed.

---

## 1. Exact Source Row Counts (`VERIFIED`)

| Table | Expected Count | Live Source Count | Difference | Status |
|---|---:|---:|---:|---|
| `auth.users` | 54 | **54** | 0 | **VERIFIED** |
| `public.profiles` | 54 | **54** | 0 | **VERIFIED** |
| `public.roles` | 5 | **5** | 0 | **VERIFIED** |
| `public.permissions` | 8 | **8** | 0 | **VERIFIED** |
| `public.role_permissions` | 0 | **0** | 0 | **VERIFIED** |
| `public.profile_roles` | 24 | **24** | 0 | **VERIFIED** |
| `public.facilities` | 1 | **1** | 0 | **VERIFIED** |
| `public.facility_employees` | 1 | **1** | 0 | **VERIFIED** |
| `public.drivers` | 5 | **5** | 0 | **VERIFIED** |
| `public.service_categories` | 14 | **14** | 0 | **VERIFIED** |
| `public.services` | 137 | **137** | 0 | **VERIFIED** |
| `public.service_prices` | 266 | **266** | 0 | **VERIFIED** |
| `public.packages` | 0 | **0** | 0 | **VERIFIED** |
| `public.package_services` | 0 | **0** | 0 | **VERIFIED** |
| `public.package_service_limits` | 0 | **0** | 0 | **VERIFIED** |

---

## 2. Auth & Profile Integrity

| Check | Result | Status |
|---|---|---|
| Auth users matching `public.profiles.id` | 54 / 54 | **VERIFIED** |
| Auth accounts without profile | 0 | **VERIFIED** |
| Orphan profiles without Auth account | 0 | **VERIFIED** |
| Active vs. inactive profiles | 53 active / 1 inactive | **VERIFIED** |
| Orphan `profile_roles.profile_id` | 0 | **VERIFIED** |
| Orphan `profile_roles.role_id` | 0 | **VERIFIED** |
| Aggregate role distribution (`profile_roles`) | `admin`: 1, `facility_employee`: 1, `driver`: 4, `customer`: 18 | **VERIFIED** |
| Profiles without any `profile_roles` row | **30** (`public.profiles`) | **WARNING** |
| `auth.identities` count & provider distribution | Not included in GoTrue list-users REST response; verify via `phase_3a_1_source_audit.sql` `SECTION 13` | **NOT AVAILABLE** |

---

## 3. Staff Mapping Integrity

| Table / Check | Result | Status |
|---|---|---|
| `public.facility_employees` total / active | 1 total / 1 active | **VERIFIED** |
| `public.facility_employees` orphan `profile_id` / `facility_id` | 0 / 0 | **VERIFIED** |
| `public.facility_employees` duplicate `profile_id` | 0 | **VERIFIED** |
| `public.facility_employees` distinct `employee_role` values | `['facility_employee']` | **VERIFIED** |
| `public.facility_employees` with `facility_employee` role in `profile_roles` | 1 / 1 | **VERIFIED** |
| `public.drivers` total / active / inactive | 5 total / 4 active / 1 inactive | **VERIFIED** |
| `public.drivers` orphan `profile_id` / duplicate `profile_id` | 0 / 0 | **VERIFIED** |
| `public.drivers` with `driver` role in `profile_roles` | **4 / 5** (**1** active `drivers` row has no `driver` role in `profile_roles`) | **WARNING** |
| Backend auth/guard compatibility (`SupabaseAuthGuard`, `AuthService`, `QrAccessGuard`, `RealtimeGateway`, `StaffService`) | Both `facility_employees` and `drivers` are actively queried and included in approved scope | **VERIFIED** |

---

## 4. Catalogue Integrity (`VERIFIED`)

| Table / Check | Result | Status |
|---|---|---|
| `public.service_categories` total | 14 (10 active, 4 inactive not deleted, 0 soft-deleted) | **VERIFIED** |
| `public.services` total | 137 (131 active, 5 inactive not deleted, 1 soft-deleted with `deleted_at IS NOT NULL`) | **VERIFIED** |
| `public.services` with `category_id IS NULL` | 0 | **VERIFIED** |
| `public.services` with orphan `category_id` | 0 | **VERIFIED** |

---

## 5. Pricing Integrity (`VERIFIED`)

| Check (`public.service_prices`) | Result | Status |
|---|---|---|
| Total rows | 266 | **VERIFIED** |
| Global prices (`facility_id IS NULL`) | 266 | **VERIFIED** |
| Facility-specific prices (`facility_id IS NOT NULL`) | 0 | **VERIFIED** |
| Orphan `service_id` / orphan `facility_id` | 0 / 0 | **VERIFIED** |
| Null, NaN, or negative `price` | 0 | **VERIFIED** |
| Invalid date range (`effective_to <= effective_from`) | 0 | **VERIFIED** |
| Duplicate `(service_id, facility_id, effective_from)` | 0 | **VERIFIED** |
| Overlapping effective periods for same `(service_id, facility_id)` | 0 | **VERIFIED** |

---

## 6. Package Integrity (`VERIFIED`)

| Table | Row Count | FK / Duplicate / Consistency Check | Status |
|---|---:|---|---|
| `public.packages` | 0 | Clean (0 rows) | **VERIFIED** |
| `public.package_services` | 0 | Clean (0 rows) | **VERIFIED** |
| `public.package_service_limits` | 0 | Clean (0 rows) | **VERIFIED** |

- Schema note: `package_services` has `created_at` and nullable `usage_limit`; `package_service_limits` has `NOT NULL usage_limit CHECK (usage_limit >= 0)`. Both tables currently contain 0 rows.

---

## 7. Foreign-Key Dependency Integrity (`VERIFIED`)

- All foreign keys among the approved tables (`profiles → auth.users`, `role_permissions → roles/permissions`, `profile_roles → profiles/roles`, `facility_employees → facilities/profiles`, `drivers → profiles`, `services → service_categories`, `service_prices → services/facilities`, `package_services → packages/services`, `package_service_limits → packages/services`) have **0 orphan rows** — **VERIFIED**.
- **Dependencies on excluded customer/operational tables**: **0** — none of the approved tables reference `customers`, `customer_addresses`, `orders`, `payments`, `refund_requests`, `delivery_assignments`, `claims`, or `notifications` — **VERIFIED**.

---

## 8. Storage Dependencies

| Check | Result | Status |
|---|---|---|
| Existing buckets on source | 6 private (`public: false`) buckets: `customer-product-photos`, `facility-order-images`, `delivery-proofs`, `damage-reports`, `driver-documents`, `customer-claim-photos` | **VERIFIED** |
| `public.profiles.avatar_path` non-null count | **0 / 54** (no profile avatars to copy) | **VERIFIED** |
| Aggregate object counts & total bytes in `storage.objects` | Requires direct SQL against `storage.objects` (not exposed via bucket-list REST) | **NOT AVAILABLE** |
| `driver-documents` bucket | Private operational bucket; confirm whether any existing driver document files must be copied to target | **WARNING** |

- Bucket schemas (empty private buckets + storage RLS policies) should be recreated on target so future uploads work.

---

## 9. Backend Runtime Dependencies

Inspected `backend/src/modules/` (`auth`, `staff`, `facility`, `drivers`, `services`, `admin-management`, `packages`, `notifications`) and `backend/src/common/guards/`:

| Dependency | Status | Notes |
|---|---|---|
| `roles`, `permissions`, `role_permissions`, `profiles`, `profile_roles`, `facilities`, `facility_employees`, `drivers`, `service_categories` (with `deleted_at`), `services` (with `deleted_at`), `service_prices`, `packages`, `package_services`, `package_service_limits` | **VERIFIED** | All in approved scope. |
| Notification worker empty schema (`notifications` with `processing_started_at`, `notification_type`, `body`; `notification_delivery_attempts`; `device_tokens`; `notification_preferences`; `worker_leases`; RPCs `acquire_or_renew_worker_lease` with 42702 fix, `verify_worker_lease`, `release_worker_lease`) | **VERIFIED** | Required as empty schema objects on target. |
| `public.checkout_pricing_policies` | **WARNING** | Queried by `AdminCatalogueService` and `ServicesService.pricingPolicy()`. Not in approved data list—confirm whether its configuration row(s) should be migrated so checkout fees/GST/thresholds work immediately. |
| `public.order_status_transitions` | **WARNING** | Static state-machine lookup table required by order-transition triggers/functions. Must be populated with its seed rows on target even though `orders` data is excluded. |
| Audit & config tables (`admin_catalogue_audit`, `admin_staff_action_audit`, `admin_activity_logs`, `system_configurations`, `feature_flags`, `app_version_configs`, `facility_service_pincodes`, `facility_machines`) | **WARNING** | Required as empty schema tables (and check if any non-operational config rows exist in `system_configurations` / `feature_flags` / `app_version_configs`). |
| `admin_catalogue_change_atomic` RPC & facility/RBAC helper RPCs | **VERIFIED** (schema dependency) | Must be included in target schema provisioning. |

---

## 10. Recommended Migration Ordering

1. **Target Readiness Gate**: Execute `phase_3a_1_source_audit.sql` and `phase_3a_1_target_audit.sql` to verify target cleanliness, `postgis`/`pgcrypto` availability, and `auth.users` / `auth.identities` schema parity.
2. **Schema Provisioning (Target)**: Extensions (`postgis`, `pgcrypto`) → custom enums → all public tables (matching live source schema including `deleted_at`, `processing_started_at`, `drivers` telemetry columns, and `worker_leases`) → functions (including 42702-fixed `acquire_or_renew_worker_lease`) → triggers → indexes → RLS policies → grants → empty private Storage buckets.
3. **Auth Migration**: Import all 54 `auth.users` + `auth.identities` (preserving UUIDs and bcrypt password hashes), coordinating `handle_new_user()` trigger so profile inserts do not collide.
4. **Approved Data Import (FK-safe order)**:
   - `roles` (5) → `permissions` (8) → `role_permissions` (0)
   - `profiles` (54) → `profile_roles` (24)
   - `facilities` (1) → `facility_employees` (1) → `drivers` (5)
   - `service_categories` (14) → `services` (137) → `service_prices` (266)
   - `packages` (0) → `package_services` (0) → `package_service_limits` (0)
   - *(Plus `order_status_transitions` seed rows and `checkout_pricing_policies` config if approved.)*
5. **Post-Migration Verification**: Exact row-count parity, FK checks, RLS checks, notification lease RPC check, and backend `/v1/health/ready` check.

---

## 11. Data Migration Risks

1. **BLOCKED (Target Catalog Parity)**: Target `ifnunfozygojtuiscrmd` has not yet been audited via `phase_3a_1_target_audit.sql` (`auth.users` / `auth.identities` column compatibility and empty-target verification remain pending).
2. **WARNING (`public.drivers` — 1 row)**: 1 active `drivers` row has no `driver` role in `profile_roles` (will be preserved as-is unless intentionally corrected after review).
3. **WARNING (`public.profiles` — 30 rows)**: 30 of 54 profiles have no `profile_roles` mapping (preserved alongside all 54 Auth accounts per approved scope).
4. **WARNING (Static Config Tables)**: `checkout_pricing_policies` and `order_status_transitions` are required at runtime even when operational/order data is excluded.
5. **WARNING (`auth.identities` count)**: Exact `auth.identities` count and provider distribution remain to be confirmed from `phase_3a_1_source_audit.sql` `SECTION 13`.

---

## 12. Final Migration Readiness Status

- **Source Data Integrity**: **VERIFIED** (0 orphan FKs, 0 pricing overlaps/duplicates, 0 invalid prices/dates, 54/54 Auth-to-profile UUID parity, exact match on all 15 approved table counts, 2 minor non-blocking data warnings documented).
- **Overall Phase 3B Readiness**: **BLOCKED** pending your manual execution of `phase_3a_1_source_audit.sql` (for `auth.identities` + live `pg_catalog` policies/triggers) and `phase_3a_1_target_audit.sql` on `ifnunfozygojtuiscrmd`, plus confirmation on whether to include `checkout_pricing_policies` and `order_status_transitions` config rows.
