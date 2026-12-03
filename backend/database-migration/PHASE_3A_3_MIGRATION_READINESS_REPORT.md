# Bright & White — Phase 3A.3 Migration Readiness Report

- **Source Project**: `snvfpzjovkjjdslgmwjy`
- **Target Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **Execution Status**: Package generated and statically validated. **No migration SQL or data imports were executed.**

---

## 1. Remaining Audit Issues & Resolution Status

### A. Driver Role Mismatch — `VERIFIED` / `REQUIRES OWNER APPROVAL`
- Live source `public.drivers` has **5 rows**:
  - 3 rows: `driver.is_active = true`, `profile.is_active = true`, `roles = ['driver']`
  - 1 row: `driver.is_active = false`, `profile.is_active = false`, `roles = ['driver']`
  - **1 row**: `driver.is_active = true`, `profile.is_active = true`, **`roles = []`** (`isFacilityEmployee = false`, `isCustomer = false`).
- **Authorization impact (`VERIFIED`)**: `SupabaseAuthGuard` ([supabase-auth.guard.ts:169-240](file:///D:/techyArts/B-W/backend/src/common/guards/supabase-auth.guard.ts#L169-L240)) resolves `request.user.roles` strictly from `public.profile_roles`. That 1 driver receives `roles = []` and is denied `@Roles('driver')` routes; `facility_employees` does not authorize it.
- **Decision**: Preserved as-is without auto-assigning a role. Owner must decide post-migration whether that account should receive the `driver` role or be deactivated (`REQUIRES OWNER APPROVAL`).

### B. 30 Profiles Without `profile_roles` — `VERIFIED`
- Live breakdown of the 30 unmapped profiles (all 30 `is_active = true`):
  - `6` have a `public.customers` row.
  - `1` has a `public.drivers` row (the mismatched active driver above).
  - `0` have a `public.facility_employees` row.
  - `23` have no role and no subtable (standard Auth signups / test accounts).
- **Authorization impact (`VERIFIED`)**: `SupabaseAuthGuard` permits any active `profiles` row to authenticate with `roles = []` (no crash or login block); `@Roles(...)` staff/admin/driver endpoints properly deny them. Preserved without inventing role assignments.

### C. Runtime Configuration Tables — `VERIFIED` / `REQUIRES OWNER APPROVAL`
- **`public.checkout_pricing_policies` (`3` live rows)** — `VERIFIED`:
  - Columns: `id`, `pickup_delivery_fee`, `free_delivery_threshold`, `gst_rate_percent`, `effective_from`, `created_by` (FK → `profiles(id)`), `minimum_order_amount`.
  - Used by `AdminCatalogueService`, `OrdersService`, and `ServicesService.pricingPolicy()`. Included in `migration-manifest.json` (`category: runtime_config`).
- **`public.order_status_transitions` (`44` live rows)** — `VERIFIED`:
  - Columns: `from_status`, `to_status` (composite PK).
  - Required by order state-machine validation/triggers. Included in `migration-manifest.json` (`category: runtime_seed`).
- **Additional live config tables discovered (`REQUIRES OWNER APPROVAL`)**:
  - `public.system_configurations` (`5` rows — contains `is_secret` flag; review before copying).
  - `public.app_version_configs` (`2` rows — mobile app version check config).
  - `public.feature_flags` (`0` rows).

### D. Storage Dependencies — `VERIFIED`
- All 6 source buckets are private (`public: false`):
  - `driver-documents`: **0 objects** (`VERIFIED`) — recreate empty private bucket (`copyObjects: true`, 0 files to transfer).
  - `customer-product-photos`, `facility-order-images`, `damage-reports`: **0 objects** each — recreate empty private buckets.
  - `delivery-proofs` (`2` top-level entries) & `customer-claim-photos` (`2` top-level entries): excluded operational/claim data — recreate empty private buckets, do **not** copy objects.
  - `public.profiles.avatar_path`: **0 / 54** non-null — no avatar files to transfer.

### E. Auth Identity Compatibility — `BLOCKED` / `NOT VERIFIED`
- Source `auth.users` count = `54` (`VERIFIED`), 1:1 with `public.profiles` (`VERIFIED`).
- Exact `auth.identities` count, source/target `auth.users` & `auth.identities` column parity, and `auth.schema_migrations` version comparison are **`BLOCKED`** until the owner runs `01_source_preflight.sql` + `02_target_preflight.sql` (or `phase_3a_1_*_audit.sql`) in both SQL Editors.
- Login preservation is **not** claimed until verified on target (`06_auth_migration_plan.md`).

---

## 2. Approved Migration Scope (`VERIFIED`)

- **Included Data (16 tables + Auth)**: `auth.users` + `auth.identities` (54), `roles` (5), `permissions` (8), `role_permissions` (0), `profiles` (54), `profile_roles` (24), `facilities` (1), `facility_employees` (1), `drivers` (5), `service_categories` (14), `services` (137), `service_prices` (266), `packages` (0), `package_services` (0), `package_service_limits` (0), `checkout_pricing_policies` (3), `order_status_transitions` (44).
- **Schema-Only Empty Objects**: All operational tables (`customers`, `customer_addresses`, `orders`, `order_items`, `payments`, `refunds`, `driver_assignments`, `customer_order_claims`, audit tables) + notification-worker objects (`notifications` with `processing_started_at`, `notification_delivery_attempts`, `device_tokens`, `notification_preferences`, `worker_leases`, and 3 lease RPCs with the `42702` fix) + all 49 backend-invoked RPCs.
- **Excluded Data**: All customer, order, payment, refund, delivery, claim, and notification/device-token operational rows.

---

## 3. Full Backend Dependency Matrix (`VERIFIED` via static scan of `backend/src/`)

| Object | Used By | Required on Target | Data Required | Migration Decision |
|---|---|---|---|---|
| `roles`, `permissions`, `role_permissions` | `auth`, `staff`, `common` | Yes | Yes (5 / 8 / 0) | **INCLUDE DATA** |
| `profiles`, `profile_roles` | `auth`, `common`, `staff`, `admin-management`, `orders`, `facility`, `drivers`, `realtime`, `qr`, `otp`, `logistics`, `production` | Yes | Yes (54 / 24) | **INCLUDE DATA** |
| `facilities`, `facility_employees`, `drivers` | `auth`, `common`, `staff`, `facility`, `drivers`, `logistics`, `orders`, `payments`, `delivery`, `qr`, `realtime`, `services`, `admin-management` | Yes | Yes (1 / 1 / 5) | **INCLUDE DATA** |
| `service_categories`, `services`, `service_prices` | `admin-management`, `orders`, `services` | Yes | Yes (14 / 137 / 266) | **INCLUDE DATA** |
| `packages`, `package_services`, `package_service_limits` | `admin-management`, `packages` | Yes | Yes (0 / 0 / 0) | **INCLUDE DATA** |
| `checkout_pricing_policies` | `admin-management`, `orders`, `services` | Yes | Yes (3) | **INCLUDE CONFIG (`REQUIRES OWNER APPROVAL`)** |
| `order_status_transitions` | Order state-machine triggers/RPCs | Yes | Yes (44) | **INCLUDE SEED (`REQUIRES OWNER APPROVAL`)** |
| `system_configurations`, `app_version_configs`, `feature_flags`, `admin_growth_settings`, `facility_service_pincodes` | `admin-management`, `growth`, `orders` | Yes | Review (5 / 2 / 0 / ? / ?) | **SCHEMA ONLY / `REQUIRES OWNER APPROVAL` FOR CONFIG ROWS** |
| `notifications`, `notification_delivery_attempts`, `device_tokens`, `notification_preferences`, `worker_leases` | `notifications`, `customers`, `admin-management`, `supabase` | Yes | No (0 rows) | **SCHEMA ONLY (EMPTY)** |
| `customers`, `customer_addresses`, `orders`, `order_items`, `order_status_history`, `order_otps`, `order_qr_codes`, `qr_scan_logs` | `customers`, `orders`, `delivery`, `drivers`, `facility`, `qr`, `otp`, `payments`, `claims`, `admin-management` | Yes | No | **EXCLUDE DATA (SCHEMA ONLY)** |
| `payment_orders`, `payment_transactions`, `payment_webhook_events`, `refund_requests` | `payments`, `admin-management` | Yes | No | **EXCLUDE DATA (SCHEMA ONLY)** |
| `driver_assignments`, `driver_live_locations`, `driver_navigation_events`, `driver_trip_locations`, `facility_*`, `garment_inspections`, `customer_order_claims`, `offers`, `offer_redemptions`, `referrals`, `loyalty_point_transactions`, `package_subscriptions`, `package_usage`, `password_reset_challenges`, `push_devices`, `admin_*_audit`, `admin_activity_logs` | Operational / audit / growth modules | Yes | No | **EXCLUDE DATA (SCHEMA ONLY)** |
| 49 Backend RPCs (`acquire_or_renew_worker_lease`, `release_worker_lease`, `admin_catalogue_change_atomic`, `change_order_status`, `create_customer_order_with_rewards_atomic`, `find_driver_assignment_candidates`, `record_captured_payment_atomic`, etc.) | All backend modules | Yes | N/A | **EXPORT VIA `pg_dump --schema-only` + `03_target_schema.sql`** |
| 6 Private Storage Buckets (`customer-claim-photos`, `delivery-proofs`, `driver-documents`, `customer-product-photos`, `facility-order-images`, `damage-reports`) | `claims`, `delivery`, `admin-management`, mobile | Yes | No (0 approved objects) | **RECREATE EMPTY PRIVATE BUCKETS** |

---

## 4. Source & Target Readiness

- **Source (`snvfpzjovkjjdslgmwjy`)**: **VERIFIED** (all counts, FKs, pricing, and buckets verified read-only; live `pg_catalog` policies/triggers/Auth columns pending `01_source_preflight.sql`).
- **Target (`ifnunfozygojtuiscrmd`)**: **BLOCKED** — target credentials/SQL Editor output not yet provided; must run `02_target_preflight.sql` before Stage 2.

---

## 5. Table Dependency Order (`VERIFIED`)

1. `auth.users` + `auth.identities` (54)
2. `roles` (5) → `permissions` (8) → `role_permissions` (0)
3. `profiles` (54) → `profile_roles` (24)
4. `facilities` (1) → `facility_employees` (1) → `drivers` (5)
5. `service_categories` (14) → `services` (137) → `service_prices` (266)
6. `packages` (0) → `package_services` (0) → `package_service_limits` (0)
7. `checkout_pricing_policies` (3) → `order_status_transitions` (44)

---

## 6. Scripts Created & How to Run

All files are in `backend/database-migration/` (see `README.md` and `09_migration_runbook.md`):
- `migration-manifest.json`
- `01_source_preflight.sql`, `02_target_preflight.sql`, `03_target_schema.sql`, `08_post_migration_verification.sql`
- `04_reference_data_export.mjs`, `05_reference_data_import.mjs`, `07_storage_migration.mjs`
- `06_auth_migration_plan.md`, `09_migration_runbook.md`, `README.md`

---

## 7. Risks & Fallback Procedures

- **Target schema drift (`VERIFIED` risk)**: Because live source has 94 tables and 316 RPCs (with differences vs. local migration files), use `pg_dump --schema-only --schema=public` from live source + `03_target_schema.sql` rather than replaying local migrations blindly.
- **Auth hash incompatibility (`NOT VERIFIED`)**: If `auth.users` schemas differ between source and target, fall back to Admin API UUID-preserving import + controlled password reset (`06_auth_migration_plan.md`).
- **Rollback**: Source `snvfpzjovkjjdslgmwjy` is untouched throughout; rollback is simply keeping Hostinger pointed at `snvfpzjovkjjdslgmwjy`.

---

## 8. Exact Manual Steps Required From Project Owner

1. Run `01_source_preflight.sql` (and `phase_3a_1_source_audit.sql`) in `snvfpzjovkjjdslgmwjy` SQL Editor.
2. Run `02_target_preflight.sql` (and `phase_3a_1_target_audit.sql`) in `ifnunfozygojtuiscrmd` SQL Editor.
3. Confirm approval for:
   - Including `checkout_pricing_policies` (3 rows) and `order_status_transitions` (44 rows), plus whether to copy `app_version_configs` (2 rows) / non-secret `system_configurations`.
   - Leaving the 1 mismatched active `drivers` row as-is (or adjusting it post-migration).
4. Share the preflight outputs to clear the `BLOCKED` target/Auth compatibility gate before executing Stages 2–7 of `09_migration_runbook.md`.
