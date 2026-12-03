# Bright & White — Phase 3B P0-1 Source Schema Parity Report

- **Source Project**: `snvfpzjovkjjdslgmwjy` (`https://snvfpzjovkjjdslgmwjy.supabase.co`)
- **Target Project**: `ifnunfozygojtuiscrmd` (`https://ifnunfozygojtuiscrmd.supabase.co`)
- **P0-1 Assessment**: **`BLOCKED`**
- **Reason**: PostgreSQL 17 `pg_dump.exe` is installed locally (`C:\Program Files\PostgreSQL\17\bin\pg_dump.exe`), **but no source PostgreSQL connection URI or database password** (`DATABASE_URL`, `DIRECT_URL`, `POSTGRES_URL`, `SOURCE_PG_URL`, or `pgpass.conf`) is configured in this workspace. Consequently, an authoritative live `pg_dump --schema-only --no-owner --no-privileges --schema=public` could **not** be executed, and `source_public_schema.sql` was **intentionally NOT fabricated** from local migration files (which have verified drift against live production).
- **Safety Confirmation**: Zero modifications were made to source or target databases; no target provisioning, Auth migration, data import, env changes, deployments, or Git commits were executed.

---

## 1. Exact Command to Unblock P0-1 (Run With Source PostgreSQL URI)

Once the project owner provides the source direct PostgreSQL connection string for `snvfpzjovkjjdslgmwjy`, run:

```powershell
$env:SOURCE_PG_URL = "postgresql://postgres:<DB_PASSWORD>@db.snvfpzjovkjjdslgmwjy.supabase.co:5432/postgres?sslmode=require"
& "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe" `
  --schema-only `
  --no-owner `
  --no-privileges `
  --schema=public `
  --file="backend/database-migration/source_public_schema.sql" `
  "$env:SOURCE_PG_URL"
```

> Note: `backend/.gitignore` already ignores `database-migration/source_public_schema.sql` (remediated in P3-1).

---

## 2. Live Source Schema Inventory vs Target Package & Repo Migrations

Data below combines **live read-only PostgREST OpenAPI inspection** (`GET /rest/v1/` on `snvfpzjovkjjdslgmwjy`) with static parsing of the **75 SQL migration files** (`backend/supabase/migrations/`) and **`03_target_schema.sql`**.

| Object Category | Live Source (`snvfpzjovkjjdslgmwjy`) | Repo Migrations (75 files) | Current `03_target_schema.sql` | Missing in `03_target_schema.sql` | Live Catalog Verification Status |
|---|---:|---:|---:|---:|---|
| **Public Tables (App)** | **86** | **89** | **19** | **67** | Verified via Live OpenAPI |
| **Public Views (App)** | **5** | **5** | **0** | **5** | Verified via Live OpenAPI |
| **PostGIS Extension Relations** | **3** | 0 (extension-managed) | 0 (extension-managed) | Do NOT recreate manually | Verified via Live OpenAPI |
| **Total Public Relations** | **94** | **94** | **19** | **72** app relations | Verified via Live OpenAPI |
| **Public Functions / RPCs (App)** | **62** (in OpenAPI) | **126** (incl. trigger fns) | **8** | **55** live OpenAPI RPCs | **PARTIAL** (trigger fns & restricted RPCs require `pg_dump`) |
| **Extension Functions (PostGIS/pgcrypto)** | **254** | 0 (extension-managed) | 0 (extension-managed) | Do NOT recreate manually | Verified via Live OpenAPI |
| **Total Exposed RPCs** | **316** | — | **8** | — | Verified via Live OpenAPI |
| **Triggers** | *Pending live `pg_dump`* | **53** | **0** | **All triggers (~53)** | **BLOCKED (requires `pg_dump` / `01_source_preflight.sql`)** |
| **RLS Policies** | *Pending live `pg_dump`* | **27** | **0** | **All RLS policies (~27+)** | **BLOCKED (requires `pg_dump` / `01_source_preflight.sql`)** |
| **Indexes** | *Pending live `pg_dump`* | **99** | **5** | **~94+ indexes** | **BLOCKED (requires `pg_dump` / `01_source_preflight.sql`)** |
| **Custom Enum Types** | **13** in column defs (**15** total w/ fn enums) | **15** | **5** | **10** enum types | **PARTIAL** (exact enum labels require `pg_dump`) |
| **Required Extensions** | `pgcrypto`, `postgis` | `pgcrypto`, `postgis` | `pgcrypto`, `postgis` | 0 | Verified |
| **Storage Buckets** | **6** (all private) | 3 created in SQL | N/A (Storage API) | Managed via `07_storage_migration.mjs` | Verified via Live Storage API |

### Positive Verification on Existing `03_target_schema.sql`
- Column-level parity check across all **19 tables** currently defined in `03_target_schema.sql` found **0 column-name discrepancies** against live source OpenAPI.
- However, `03_target_schema.sql` covers only **20.9%** of live application relations (**19 / 91**), **4.1%** of backend-invoked RPCs (**2 / 49**), **0%** of triggers, and **0%** of RLS policies. **It cannot be used standalone for full backend runtime parity.**

---

## 3. Critical Live-vs-Repository Drift Discovered

1. **Tables in Repo Migrations / Backend NOT Present in Live Source OpenAPI (3 tables)**:
   - `password_reset_challenges` — referenced by backend (`auth`), defined in `20261010140000_create_password_reset_challenges.sql`, **absent from live OpenAPI**.
   - `push_devices` — referenced by backend, defined in `20260907155337_consolidated_backend_schema.sql`, **absent from live OpenAPI**.
   - `loyalty_transactions` — defined in migrations, **absent from live OpenAPI**.
2. **Backend-Invoked RPCs NOT Present in Live Source OpenAPI (17 of 49 RPCs)**:
   - `admin_assign_driver_atomic`, `admin_catalogue_change_atomic`, `admin_claim_refund_approval_audited_atomic`, `admin_growth_change_atomic`, `admin_reassign_driver_atomic`, `admin_reject_refund_atomic`, `admin_request_order_refund_atomic`, `admin_review_customer_claim_atomic`, `admin_set_checkout_policy_atomic`, `admin_set_package_service_atomic`, `cancel_order_by_admin_atomic`, `claim_driver_job_atomic`, `confirm_facility_packing_atomic`, `facility_reassign_delivery_atomic`, `reassign_driver_assignment_atomic`, `record_facility_intake_verification_atomic`, `record_facility_qc_decision_atomic`.
   - **Action Required**: Live `pg_dump` (or `01_source_preflight.sql` Section 11) is required to distinguish whether these 17 RPCs are genuinely unapplied on `snvfpzjovkjjdslgmwjy` or exist in `pg_proc` with restricted `EXECUTE` grants.
3. **Manifest Gaps (`migration-manifest.json`)**:
   - **27** backend-referenced tables are neither in `approvedTablesInDependencyOrder` nor in `schemaOnlyEmptyTables` in `migration-manifest.json` (e.g., `admin_assignment_audit`, `admin_growth_audit`, `admin_growth_settings`, `admin_issue_decision_audit`, `facility_*`, `garment_inspections`, `loyalty_point_transactions`, `offers`, `offer_redemptions`, `order_otps`, `order_qr_codes`, `package_subscriptions`, `package_usage`, `qr_scan_logs`, `referrals`, `driver_live_locations`, `driver_navigation_events`, `driver_trip_locations`). They must be explicitly preserved as **schema-only empty tables** via the full live schema baseline.

---

## 4. Custom Enum Type Inventory (15 types)

| # | Enum Type | Observed in Live OpenAPI Columns | In `03_target_schema.sql` |
|---:|---|---|---|
| 1 | `public.assignment_status` | YES | **MISSING** |
| 2 | `public.assignment_type` | YES | **MISSING** |
| 3 | `public.damage_report_status` | YES | **MISSING** |
| 4 | `public.facility_operation_status` | YES | **MISSING** |
| 5 | `public.machine_status` | YES | **MISSING** |
| 6 | `public.missing_item_report_status` | YES | **MISSING** |
| 7 | `public.notification_channel` | YES | YES |
| 8 | `public.notification_priority` | YES | YES |
| 9 | `public.notification_status` | YES | YES |
| 10 | `public.order_status` | YES | YES |
| 11 | `public.payment_method` | YES | **MISSING** |
| 12 | `public.payment_status` | No (used in functions/legacy) | **MISSING** |
| 13 | `public.processing_batch_status` | YES | **MISSING** |
| 14 | `public.refund_status` | YES | **MISSING** |
| 15 | `public.user_role_code` | No (used in functions/legacy) | YES |

---

## 5. Missing Objects in Current `03_target_schema.sql`

### A. Missing Live Application Tables & Views (72 objects)
- **5 Missing Views**: `admin_driver_performance`, `admin_facility_performance`, `admin_machine_utilization`, `admin_order_analytics`, `admin_revenue_analytics`
- **67 Missing Live Tables**:
  `account_deletion_requests`, `admin_activity_logs`, `admin_assignment_audit`, `admin_catalogue_audit`, `admin_growth_audit`, `admin_growth_settings`, `admin_issue_decision_audit`, `admin_staff_action_audit`, `api_rate_limit_logs`, `backup_execution_logs`, `customer_addresses`, `customer_claim_photos`, `customer_order_claims`, `customers`, `damage_reports`, `delivery_proofs`, `device_tokens`, `driver_assignments`, `driver_live_locations`, `driver_location_history`, `driver_navigation_events`, `driver_trip_locations`, `facility_intake_discrepancies`, `facility_intake_policy_orders`, `facility_machines`, `facility_order_operations`, `facility_packing_items`, `facility_packing_policy_orders`, `facility_packings`, `facility_processing_batches`, `facility_qc_decisions`, `facility_service_pincodes`, `feature_flags`, `financial_audit_logs`, `garment_inspections`, `loyalty_point_transactions`, `missing_item_reports`, `notification_delivery_attempts`, `notification_preferences`, `notifications`, `offer_redemptions`, `offers`, `order_item_photos`, `order_items`, `order_otps`, `order_qr_codes`, `order_status_history`, `orders`, `package_subscriptions`, `package_usage`, `payment_orders`, `payment_transactions`, `payment_webhook_events`, `phone_auth_otps`, `processing_batch_orders`, `qr_scan_logs`, `razorpay_orders`, `razorpay_payments`, `razorpay_refunds`, `referral_codes`, `referrals`, `refund_requests`, `route_batch_stops`, `route_batches`, `security_events`, `user_consents`, `vehicles`

### B. Missing Live Application RPCs (55 exposed in live OpenAPI)
  `attach_customer_claim_photo_atomic`, `auto_assign_nearest_driver`, `award_customer_order_loyalty_points`, `can_access_facility_operation`, `can_access_processing_batch`, `cancel_customer_order_atomic`, `change_order_status`, `check_mobile_app_version`, `claim_refund_approval_atomic`, `complete_delivery_atomic`, `complete_expired_claim_period`, `complete_facility_processing_atomic`, `complete_facility_quality_check_atomic`, `complete_pickup_otp_verification`, `create_customer_order_claim_atomic`, `create_customer_order_with_package_atomic`, `create_customer_order_with_rewards_atomic`, `create_driver_assignment_atomic`, `create_order_otp_atomic`, `current_driver_id`, `find_driver_assignment_candidates`, `find_nearby_driver_jobs`, `find_nearest_available_drivers`, `finish_payment_webhook_event_atomic`, `generate_phone_otp_atomic`, `get_active_employee_facility`, `get_customer_loyalty_balance`, `has_facility_access`, `is_customer_owner`, `is_facility_employee`, `is_valid_assignment_status_transition`, `mark_refund_provider_uncertain_atomic`, `publish_driver_trip_location_atomic`, `receive_facility_order_atomic`, `record_captured_payment_atomic`, `record_delivery_otp_failure_attempt`, `record_facility_verification_atomic`, `record_failed_payment_atomic`, `record_pickup_otp_failure_attempt`, `record_provider_refund_atomic`, `record_razorpay_payment_success_atomic`, `record_user_consent_atomic`, `redeem_customer_loyalty_points`, `register_mobile_device_token`, `register_payment_webhook_event_atomic`, `request_account_deletion_atomic`, `request_refund_atomic`, `set_driver_online_status_atomic`, `start_facility_processing_atomic`, `start_facility_transit_atomic`, `transition_driver_assignment_atomic`, `update_driver_live_location_atomic`, `upsert_driver_live_location`, `validate_active_facility_employee`, `verify_phone_otp_atomic`

### C. Backend RPC Coverage Summary
- **Total Backend `.rpc()` Calls**: **49** (full file-level mapping in [BACKEND_DEPENDENCY_INVENTORY.md](file:///D:/techyArts/B-W/backend/database-migration/BACKEND_DEPENDENCY_INVENTORY.md))
- **Covered in `03_target_schema.sql`**: **2 / 49** (`acquire_or_renew_worker_lease`, `release_worker_lease`)
- **Missing in `03_target_schema.sql`**: **47 / 49** (**30** live on source OpenAPI + **17** in repo migrations but absent from live OpenAPI)

---

## 6. Object Classification & Target Creation Order

### Category 1 — Required Application Schema (Data Migrated: 9 tables)
- `facilities`, `facility_employees`, `drivers`, `service_categories`, `services`, `service_prices`, `packages`, `package_services`, `package_service_limits`
- *Notes*: `packages`, `package_services`, `package_service_limits` currently have 0 rows on source but are explicitly retained with full schema and constraints.

### Category 2 — Required Security & RBAC Schema (Data Migrated: 5 tables + RBAC Functions + RLS)
- **Tables**: `roles`, `permissions`, `role_permissions`, `profiles`, `profile_roles`
- **Functions**: `has_role`, `is_admin`, `is_manager`, `is_admin_or_manager`, `handle_new_user`, plus all RLS policies on `public.*` tables.

### Category 3 — Required Operational Schema (Schema-Only Empty on Target: 65 tables + 5 views + operational RPCs & triggers)
- **Tables**: `account_deletion_requests`, `admin_activity_logs`, `admin_assignment_audit`, `admin_catalogue_audit`, `admin_growth_audit`, `admin_issue_decision_audit`, `admin_staff_action_audit`, `api_rate_limit_logs`, `backup_execution_logs`, `customer_addresses`, `customer_claim_photos`, `customer_order_claims`, `customers`, `damage_reports`, `delivery_proofs`, `device_tokens`, `driver_assignments`, `driver_live_locations`, `driver_location_history`, `driver_navigation_events`, `driver_trip_locations`, `facility_intake_discrepancies`, `facility_intake_policy_orders`, `facility_machines`, `facility_order_operations`, `facility_packing_items`, `facility_packing_policy_orders`, `facility_packings`, `facility_processing_batches`, `facility_qc_decisions`, `financial_audit_logs`, `garment_inspections`, `loyalty_point_transactions`, `missing_item_reports`, `notification_delivery_attempts`, `notification_preferences`, `notifications`, `offer_redemptions`, `offers`, `order_item_photos`, `order_items`, `order_otps`, `order_qr_codes`, `order_status_history`, `orders`, `package_subscriptions`, `package_usage`, `payment_orders`, `payment_transactions`, `payment_webhook_events`, `phone_auth_otps`, `processing_batch_orders`, `qr_scan_logs`, `razorpay_orders`, `razorpay_payments`, `razorpay_refunds`, `referral_codes`, `referrals`, `refund_requests`, `route_batch_stops`, `route_batches`, `security_events`, `user_consents`, `vehicles`, `worker_leases`
- **Views**: `admin_driver_performance`, `admin_facility_performance`, `admin_machine_utilization`, `admin_order_analytics`, `admin_revenue_analytics`
- **Includes**: Notification worker schema (`notifications` with `processing_started_at`, `notification_delivery_attempts`, `device_tokens`, `notification_preferences`, `worker_leases`, and the 3 `worker_leases` RPCs with the `42702` fix).

### Category 4 — Required Runtime Configuration (4 tables migrated + 3 config tables reviewed)
- **Migrated in Manifest**: `checkout_pricing_policies` (3 rows), `order_status_transitions` (44 rows), `app_version_configs` (2 rows), `system_configurations` (5 non-secret rows only, `is_secret = false`).
- **Additional Config Tables (Review before copying)**: `feature_flags` (0 rows), `admin_growth_settings`, `facility_service_pincodes`.

### Category 5 — Supabase-Managed Objects Requiring Special Treatment
- **Extensions**: `pgcrypto`, `postgis` — enable via `CREATE EXTENSION IF NOT EXISTS` (do not dump extension internals).
- **`auth.users` & `auth.identities`**: Managed by Supabase GoTrue; preserve all 54 Auth UUIDs per `06_auth_migration_plan.md` **before** importing `public.profiles`.
- **`on_auth_user_created` Trigger on `auth.users`**: Must be **deferred / disabled** during the 54-account Auth + `profiles` import to avoid duplicate/conflicting profile creation, then attached after import.
- **`storage.buckets` (6 private buckets)**: Recreate via Supabase Storage API (`07_storage_migration.mjs`), not raw DDL on `storage.*`.
- **Realtime Publications (`supabase_realtime`)**: Re-register any realtime-enabled tables via `ALTER PUBLICATION supabase_realtime ADD TABLE ...` after schema provisioning (verify via `01_source_preflight.sql`).

### Category 6 — Objects That Should NOT Be Recreated Manually
- **PostGIS extension tables/views**: `spatial_ref_sys`, `geography_columns`, `geometry_columns`.
- **Extension-owned functions**: All **254** PostGIS and `pgcrypto` functions in `public` (created automatically by `CREATE EXTENSION`).
- **Supabase internal schemas/tables**: `auth.*`, `storage.*`, `realtime.*`, `supabase_migrations.*`, `vault.*`, `extensions.*`, `pg_catalog.*`.

### Authoritative Dependency & Creation Order
1. **Extensions**: `pgcrypto`, `postgis`
2. **Custom Enum Types**: All 15 `public.*` enums
3. **Auth Prerequisite**: Migrate 54 `auth.users` + `auth.identities` (with `on_auth_user_created` trigger deferred)
4. **Core Tables (No Operational FKs)**: `roles`, `permissions`, `role_permissions`, `profiles`, `profile_roles`, `facilities`, `facility_employees`, `drivers`, `service_categories`, `services`, `service_prices`, `packages`, `package_services`, `package_service_limits`
5. **Runtime Config Tables**: `checkout_pricing_policies`, `order_status_transitions`, `app_version_configs`, `system_configurations`, `feature_flags`, `admin_growth_settings`, `facility_service_pincodes`
6. **Operational Empty Tables**: All 65 operational tables (customers → addresses → orders → order_items/payments/assignments/claims/notifications/worker_leases/audit tables)
7. **Views**: All 5 `admin_*` analytics views
8. **Functions & RPCs + Security Grants**: RBAC helpers, notification-worker lease RPCs (with `42702` fix + `service_role`-only grants), and all operational/admin RPCs
9. **Indexes, Constraints, Triggers, and RLS Policies**: Full parity from live `source_public_schema.sql` (attaching `on_auth_user_created` trigger **after** reference data import)
10. **Storage Buckets**: 6 empty private buckets via `07_storage_migration.mjs`

---

## 7. Final P0-1 Assessment: `BLOCKED`

- **Status**: **`BLOCKED`**
- **Completed in this Phase**:
  - Verified live source OpenAPI inventory (**94** relations, **316** RPCs, **6** private buckets).
  - Completed full NestJS backend dependency audit (**57** `.from()` tables, **49** `.rpc()` calls, **6** buckets, **5** views) in [BACKEND_DEPENDENCY_INVENTORY.md](file:///D:/techyArts/B-W/backend/database-migration/BACKEND_DEPENDENCY_INVENTORY.md).
  - Identified all **72** missing live relations, **47 / 49** missing backend RPCs, **10** missing enums, and **100%** missing triggers/policies in `03_target_schema.sql`, plus live-vs-repo drift (**17** backend RPCs and **3** tables absent from live OpenAPI).
- **What Unblocks P0-1**:
  1. Provide the read-only source PostgreSQL connection URI for `snvfpzjovkjjdslgmwjy` (or run the `pg_dump.exe` command in Section 1) to generate the authoritative `backend/database-migration/source_public_schema.sql`.
  2. Re-verify live `pg_trigger`, `pg_policies`, `pg_indexes`, `pg_constraint`, and the 17 OpenAPI-absent backend RPCs against the generated `source_public_schema.sql`.
