# Bright & White — Backend Database & Storage Dependency Inventory

- **Source Project**: `snvfpzjovkjjdslgmwjy` (`https://snvfpzjovkjjdslgmwjy.supabase.co`)
- **Backend Scanned**: `backend/src/` (**150** TypeScript/JavaScript source files, excluding `*.spec.ts`, `*.test.ts`, and `mock-supabase.ts`)
- **Verification Sources**: Live read-only PostgREST OpenAPI (`GET /rest/v1/`), live Storage bucket list (`GET /storage/v1/bucket`), 75 SQL files in `backend/supabase/migrations/`, `backend/database-migration/03_target_schema.sql`, and `backend/database-migration/migration-manifest.json`.

## Summary Counts

| Dependency Type | Backend References | Present in Live OpenAPI | Present in `03_target_schema.sql` | Missing in `03_target_schema.sql` |
|---|---:|---:|---:|---:|
| `.from()` Tables | **57** | **55** (2 missing in live) | **13** | **44** |
| `.rpc()` Functions | **49** | **32** (17 missing in OpenAPI) | **2** | **47** |
| Database Views | **0** directly via `.from()` (5 exist on live source) | **5** | **0** | **5** |
| Storage Buckets | **2** directly in backend (**6** live private buckets total) | **6** | N/A (Storage API) | Recreated via `07_storage_migration.mjs` |

---

## 1. Backend `.from()` Table Dependencies (57 tables)

| # | Table | Live Source OpenAPI | In `03_target_schema.sql` | Manifest Status | Backend Source Files |
|---:|---|---|---|---|---|
| 1 | `admin_activity_logs` | YES | **MISSING** | `schema_only_empty` | `modules/production/production.service.ts`, `modules/staff/staff.service.ts` |
| 2 | `admin_assignment_audit` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-assignments.service.ts` |
| 3 | `admin_catalogue_audit` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-catalogue.service.ts` |
| 4 | `admin_growth_audit` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-growth.service.ts` |
| 5 | `admin_growth_settings` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-growth.service.ts`, `modules/growth/growth.service.ts`, `modules/orders/orders.service.ts` |
| 6 | `admin_issue_decision_audit` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-issues.service.ts` |
| 7 | `admin_staff_action_audit` | YES | **MISSING** | `schema_only_empty` | `modules/staff/staff.service.ts` |
| 8 | `checkout_pricing_policies` | YES | YES | `approved_data` | `modules/admin-management/admin-catalogue.service.ts`, `modules/orders/orders.service.ts`, `modules/services/services.service.ts` |
| 9 | `customer_addresses` | YES | **MISSING** | `schema_only_empty` | `modules/customers/customers.service.ts`, `modules/drivers/drivers.service.ts`, `modules/orders/orders.service.ts` |
| 10 | `customer_order_claims` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-issues.service.ts`, `modules/admin-management/admin-management.service.ts`, `modules/claims/claims.service.ts` |
| 11 | `customers` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-issues.service.ts`, `modules/admin-management/admin-management.service.ts`, `modules/auth/auth.service.ts`, `modules/claims/claims.service.ts`, `modules/customers/customers.service.ts`, `modules/drivers/drivers.service.ts`, `modules/growth/growth.service.ts`, `modules/orders/orders.service.ts`, `modules/packages/packages.service.ts`, `modules/payments/payments.service.ts` |
| 12 | `device_tokens` | YES | **MISSING** | `schema_only_empty` | `modules/customers/customers.service.ts`, `modules/notifications/notification-dispatcher.service.ts`, `modules/notifications/notifications.service.ts` |
| 13 | `driver_assignments` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-assignments.service.ts`, `modules/delivery/delivery.service.ts`, `modules/drivers/drivers.service.ts`, `modules/facility/facility.service.ts`, `modules/logistics/logistics.service.ts`, `modules/orders/orders.service.ts`, `modules/qr/qr-access.guard.ts`, `modules/qr/qr.service.ts`, `modules/staff/staff.service.ts` |
| 14 | `driver_live_locations` | YES | **MISSING** | `UNLISTED` | `modules/logistics/logistics.service.ts` |
| 15 | `driver_navigation_events` | YES | **MISSING** | `UNLISTED` | `modules/drivers/drivers.service.ts`, `modules/facility/facility.service.ts`, `modules/logistics/logistics.service.ts` |
| 16 | `driver_trip_locations` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-assignments.service.ts`, `modules/logistics/logistics.service.ts` |
| 17 | `drivers` | YES | YES | `approved_data` | `common/guards/supabase-auth.guard.ts`, `modules/admin-management/admin-assignments.service.ts`, `modules/auth/auth.service.ts`, `modules/delivery/delivery.service.ts`, `modules/drivers/drivers.service.ts`, `modules/facility/facility.service.ts`, `modules/logistics/logistics.service.ts`, `modules/orders/orders.service.ts`, `modules/payments/payments.service.ts`, `modules/qr/qr-access.guard.ts`, `modules/qr/qr.service.ts`, `modules/realtime/realtime.gateway.ts`, `modules/staff/staff.service.ts` |
| 18 | `facilities` | YES | YES | `approved_data` | `common/guards/supabase-auth.guard.ts`, `modules/admin-management/admin-facility-oversight.service.ts`, `modules/auth/auth.service.ts`, `modules/drivers/drivers.service.ts`, `modules/facility/facility.service.ts`, `modules/logistics/logistics.service.ts`, `modules/orders/orders.service.ts`, `modules/services/services.service.ts`, `modules/staff/staff.service.ts` |
| 19 | `facility_employees` | YES | YES | `approved_data` | `common/guards/supabase-auth.guard.ts`, `modules/auth/auth.service.ts`, `modules/facility/facility.service.ts`, `modules/logistics/logistics.service.ts`, `modules/qr/qr-access.guard.ts`, `modules/realtime/realtime.gateway.ts`, `modules/staff/staff.service.ts` |
| 20 | `facility_intake_discrepancies` | YES | **MISSING** | `UNLISTED` | `modules/facility/facility.service.ts` |
| 21 | `facility_machines` | YES | **MISSING** | `UNLISTED` | `modules/facility/facility.service.ts` |
| 22 | `facility_order_operations` | YES | **MISSING** | `UNLISTED` | `modules/facility/facility.service.ts`, `modules/staff/staff.service.ts` |
| 23 | `facility_packing_items` | YES | **MISSING** | `UNLISTED` | `modules/facility/facility.service.ts` |
| 24 | `facility_packing_policy_orders` | YES | **MISSING** | `UNLISTED` | `modules/facility/facility.service.ts` |
| 25 | `facility_packings` | YES | **MISSING** | `UNLISTED` | `modules/facility/facility.service.ts` |
| 26 | `facility_qc_decisions` | YES | **MISSING** | `UNLISTED` | `modules/facility/facility.service.ts` |
| 27 | `facility_service_pincodes` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-facility-oversight.service.ts`, `modules/orders/orders.service.ts` |
| 28 | `garment_inspections` | YES | **MISSING** | `UNLISTED` | `modules/facility/facility.service.ts` |
| 29 | `loyalty_point_transactions` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-growth.service.ts`, `modules/growth/growth.service.ts` |
| 30 | `notification_delivery_attempts` | YES | **MISSING** | `schema_only_empty` | `modules/notifications/notification-dispatcher.service.ts` |
| 31 | `notification_preferences` | YES | **MISSING** | `schema_only_empty` | `modules/notifications/notification-dispatcher.service.ts` |
| 32 | `notifications` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-issues.service.ts`, `modules/notifications/notification-dispatcher.service.ts`, `modules/notifications/notifications.service.ts`, `modules/supabase/supabase.service.ts` |
| 33 | `offer_redemptions` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-growth.service.ts`, `modules/growth/growth.service.ts` |
| 34 | `offers` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-growth.service.ts`, `modules/growth/growth.service.ts` |
| 35 | `order_items` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-catalogue.service.ts`, `modules/drivers/drivers.service.ts`, `modules/facility/facility.service.ts` |
| 36 | `order_otps` | YES | **MISSING** | `UNLISTED` | `modules/delivery/delivery.service.ts`, `modules/otp/otp.service.ts` |
| 37 | `order_qr_codes` | YES | **MISSING** | `UNLISTED` | `modules/drivers/drivers.service.ts`, `modules/facility/facility.service.ts`, `modules/qr/qr-access.guard.ts`, `modules/qr/qr.service.ts` |
| 38 | `order_status_history` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-issues.service.ts`, `modules/delivery/delivery.service.ts`, `modules/orders/orders.service.ts` |
| 39 | `orders` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-assignments.service.ts`, `modules/admin-management/admin-facility-oversight.service.ts`, `modules/admin-management/admin-issues.service.ts`, `modules/admin-management/admin-management.service.ts`, `modules/claims/claims.service.ts`, `modules/customers/customers.service.ts`, `modules/delivery/delivery.service.ts`, `modules/drivers/drivers.service.ts`, `modules/facility/facility.service.ts`, `modules/logistics/logistics.service.ts`, `modules/orders/orders.service.ts`, `modules/otp/otp.service.ts`, `modules/payments/payments.service.ts`, `modules/qr/qr-access.guard.ts`, `modules/qr/qr.service.ts`, `modules/realtime/realtime.gateway.ts` |
| 40 | `package_service_limits` | YES | YES | `approved_data` | `modules/admin-management/admin-catalogue.service.ts` |
| 41 | `package_services` | YES | YES | `approved_data` | `modules/admin-management/admin-catalogue.service.ts`, `modules/admin-management/admin-growth.service.ts`, `modules/packages/packages.service.ts` |
| 42 | `package_subscriptions` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-catalogue.service.ts`, `modules/admin-management/admin-growth.service.ts`, `modules/packages/packages.service.ts` |
| 43 | `package_usage` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-catalogue.service.ts`, `modules/packages/packages.service.ts` |
| 44 | `packages` | YES | YES | `approved_data` | `modules/admin-management/admin-catalogue.service.ts`, `modules/admin-management/admin-growth.service.ts`, `modules/packages/packages.service.ts` |
| 45 | `password_reset_challenges` | **NO (DRIFT)** | **MISSING** | `UNLISTED` | `modules/auth/email-verification.service.ts`, `modules/auth/password-reset.service.ts` |
| 46 | `payment_orders` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-issues.service.ts`, `modules/admin-management/admin-management.service.ts`, `modules/payments/payments.service.ts` |
| 47 | `payment_transactions` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-issues.service.ts`, `modules/payments/payments.service.ts` |
| 48 | `profile_roles` | YES | YES | `approved_data` | `common/guards/supabase-auth.guard.ts`, `modules/admin-management/admin-catalogue.service.ts`, `modules/admin-management/admin-growth.service.ts`, `modules/auth/auth.service.ts`, `modules/logistics/logistics.service.ts`, `modules/orders/orders.service.ts`, `modules/otp/otp.service.ts`, `modules/qr/qr.service.ts`, `modules/realtime/realtime.gateway.ts`, `modules/staff/staff.service.ts` |
| 49 | `profiles` | YES | YES | `approved_data` | `common/guards/supabase-auth.guard.ts`, `modules/admin-management/admin-management.service.ts`, `modules/auth/auth.service.ts`, `modules/auth/password-reset.service.ts`, `modules/customers/customers.service.ts`, `modules/drivers/drivers.service.ts`, `modules/facility/facility.service.ts`, `modules/production/production.service.ts`, `modules/realtime/realtime.gateway.ts`, `modules/staff/staff.service.ts` |
| 50 | `push_devices` | **NO (DRIFT)** | **MISSING** | `UNLISTED` | `modules/customers/customers.service.ts` |
| 51 | `qr_scan_logs` | YES | **MISSING** | `UNLISTED` | `modules/qr/qr.service.ts` |
| 52 | `referrals` | YES | **MISSING** | `UNLISTED` | `modules/admin-management/admin-growth.service.ts`, `modules/growth/growth.service.ts` |
| 53 | `refund_requests` | YES | **MISSING** | `schema_only_empty` | `modules/admin-management/admin-issues.service.ts`, `modules/payments/payments.service.ts` |
| 54 | `roles` | YES | YES | `approved_data` | `modules/auth/auth.service.ts`, `modules/staff/staff.service.ts` |
| 55 | `service_categories` | YES | YES | `approved_data` | `modules/admin-management/admin-catalogue.service.ts`, `modules/orders/orders.service.ts`, `modules/services/services.service.ts` |
| 56 | `service_prices` | YES | YES | `approved_data` | `modules/admin-management/admin-catalogue.service.ts`, `modules/orders/orders.service.ts`, `modules/services/services.service.ts` |
| 57 | `services` | YES | YES | `approved_data` | `modules/admin-management/admin-catalogue.service.ts`, `modules/admin-management/admin-growth.service.ts`, `modules/orders/orders.service.ts`, `modules/services/services.service.ts` |

---

## 2. Backend `.rpc()` Function Dependencies (49 RPCs)

> **Important Drift Finding**: All **49** backend-called RPCs exist in `backend/supabase/migrations/`. However, **32** appear in the live source PostgREST OpenAPI spec and **17** do **not** appear in live OpenAPI. Only a live `pg_dump` or `pg_proc` audit (`01_source_preflight.sql`) can confirm whether those 17 RPCs are absent from live source or exist with restricted `EXECUTE` privileges.

| # | RPC Function | Live Source OpenAPI | In Repo Migrations | In `03_target_schema.sql` | Backend Source Files |
|---:|---|---|---|---|---|
| 1 | `acquire_or_renew_worker_lease` | YES | YES | YES | `modules/notifications/notification-dispatcher.service.ts` |
| 2 | `admin_assign_driver_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-assignments.service.ts` |
| 3 | `admin_catalogue_change_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-catalogue.service.ts` |
| 4 | `admin_claim_refund_approval_audited_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/payments/payments.service.ts` |
| 5 | `admin_growth_change_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-growth.service.ts` |
| 6 | `admin_reassign_driver_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-assignments.service.ts` |
| 7 | `admin_reject_refund_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-issues.service.ts` |
| 8 | `admin_request_order_refund_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-issues.service.ts` |
| 9 | `admin_review_customer_claim_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-issues.service.ts` |
| 10 | `admin_set_checkout_policy_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-catalogue.service.ts` |
| 11 | `admin_set_package_service_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-catalogue.service.ts`, `modules/admin-management/admin-growth.service.ts` |
| 12 | `attach_customer_claim_photo_atomic` | YES | YES | **MISSING** | `modules/claims/claims.service.ts` |
| 13 | `cancel_customer_order_atomic` | YES | YES | **MISSING** | `modules/orders/orders.service.ts` |
| 14 | `cancel_order_by_admin_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/admin-management/admin-management.service.ts` |
| 15 | `change_order_status` | YES | YES | **MISSING** | `modules/delivery/delivery.service.ts`, `modules/orders/orders.service.ts` |
| 16 | `claim_driver_job_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/drivers/drivers.service.ts` |
| 17 | `complete_delivery_atomic` | YES | YES | **MISSING** | `modules/delivery/delivery.service.ts` |
| 18 | `complete_expired_claim_period` | YES | YES | **MISSING** | `modules/orders/orders.service.ts` |
| 19 | `complete_facility_processing_atomic` | YES | YES | **MISSING** | `modules/facility/facility.service.ts` |
| 20 | `complete_facility_quality_check_atomic` | YES | YES | **MISSING** | `modules/facility/facility.service.ts` |
| 21 | `complete_pickup_otp_verification` | YES | YES | **MISSING** | `modules/otp/otp.service.ts` |
| 22 | `confirm_facility_packing_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/facility/facility.service.ts` |
| 23 | `create_customer_order_claim_atomic` | YES | YES | **MISSING** | `modules/claims/claims.service.ts` |
| 24 | `create_customer_order_with_package_atomic` | YES | YES | **MISSING** | `modules/orders/orders.service.ts` |
| 25 | `create_customer_order_with_rewards_atomic` | YES | YES | **MISSING** | `modules/orders/orders.service.ts` |
| 26 | `create_driver_assignment_atomic` | YES | YES | **MISSING** | `modules/admin-management/admin-assignments.service.ts`, `modules/drivers/drivers.service.ts`, `modules/logistics/logistics.service.ts` |
| 27 | `create_order_otp_atomic` | YES | YES | **MISSING** | `modules/otp/otp.service.ts` |
| 28 | `facility_reassign_delivery_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/facility/facility.service.ts` |
| 29 | `find_driver_assignment_candidates` | YES | YES | **MISSING** | `modules/facility/facility.service.ts`, `modules/logistics/logistics.service.ts`, `modules/orders/orders.service.ts`, `modules/payments/payments.service.ts` |
| 30 | `find_nearby_driver_jobs` | YES | YES | **MISSING** | `modules/logistics/logistics.service.ts` |
| 31 | `finish_payment_webhook_event_atomic` | YES | YES | **MISSING** | `modules/payments/payments.service.ts` |
| 32 | `mark_refund_provider_uncertain_atomic` | YES | YES | **MISSING** | `modules/payments/payments.service.ts` |
| 33 | `publish_driver_trip_location_atomic` | YES | YES | **MISSING** | `modules/drivers/drivers.service.ts`, `modules/logistics/logistics.service.ts` |
| 34 | `reassign_driver_assignment_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/logistics/logistics.service.ts` |
| 35 | `receive_facility_order_atomic` | YES | YES | **MISSING** | `modules/facility/facility.service.ts` |
| 36 | `record_captured_payment_atomic` | YES | YES | **MISSING** | `modules/payments/payments.service.ts` |
| 37 | `record_delivery_otp_failure_attempt` | YES | YES | **MISSING** | `modules/delivery/delivery.service.ts` |
| 38 | `record_facility_intake_verification_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/facility/facility.service.ts` |
| 39 | `record_facility_qc_decision_atomic` | **NOT IN OPENAPI** | YES | **MISSING** | `modules/facility/facility.service.ts` |
| 40 | `record_facility_verification_atomic` | YES | YES | **MISSING** | `modules/facility/facility.service.ts` |
| 41 | `record_failed_payment_atomic` | YES | YES | **MISSING** | `modules/payments/payments.service.ts` |
| 42 | `record_pickup_otp_failure_attempt` | YES | YES | **MISSING** | `modules/otp/otp.service.ts` |
| 43 | `record_provider_refund_atomic` | YES | YES | **MISSING** | `modules/payments/payments.service.ts` |
| 44 | `register_payment_webhook_event_atomic` | YES | YES | **MISSING** | `modules/payments/payments.service.ts` |
| 45 | `release_worker_lease` | YES | YES | YES | `modules/notifications/notification-dispatcher.service.ts` |
| 46 | `request_refund_atomic` | YES | YES | **MISSING** | `modules/payments/payments.service.ts` |
| 47 | `start_facility_processing_atomic` | YES | YES | **MISSING** | `modules/facility/facility.service.ts` |
| 48 | `start_facility_transit_atomic` | YES | YES | **MISSING** | `modules/logistics/logistics.service.ts` |
| 49 | `transition_driver_assignment_atomic` | YES | YES | **MISSING** | `modules/drivers/drivers.service.ts`, `modules/logistics/logistics.service.ts` |

---

## 3. Database Views (5 live views)

| # | View Name | Live Source OpenAPI | In `03_target_schema.sql` | Direct Backend `.from()` Calls |
|---:|---|---|---|---|
| 1 | `admin_driver_performance` | YES | **MISSING** | 0 (analytics/reporting view) |
| 2 | `admin_facility_performance` | YES | **MISSING** | 0 (analytics/reporting view) |
| 3 | `admin_machine_utilization` | YES | **MISSING** | 0 (analytics/reporting view) |
| 4 | `admin_order_analytics` | YES | **MISSING** | 0 (analytics/reporting view) |
| 5 | `admin_revenue_analytics` | YES | **MISSING** | 0 (analytics/reporting view) |

---

## 4. Storage Bucket Dependencies (6 live private buckets)

| # | Bucket Name | Live Privacy | Direct Backend References | Target Migration Action |
|---:|---|---|---|---|
| 1 | `customer-product-photos` | Private (`public: false`) | *None in backend/src (mobile/client or future workflow)* | Recreate empty private bucket (excluded customer/order data) |
| 2 | `facility-order-images` | Private (`public: false`) | *None in backend/src (mobile/client or future workflow)* | Recreate empty private bucket (excluded order data) |
| 3 | `delivery-proofs` | Private (`public: false`) | `modules/delivery/delivery.service.ts` | Recreate empty private bucket (2 excluded source entries) |
| 4 | `damage-reports` | Private (`public: false`) | *None in backend/src (mobile/client or future workflow)* | Recreate empty private bucket (excluded operational data) |
| 5 | `driver-documents` | Private (`public: false`) | *None in backend/src (mobile/client or future workflow)* | Recreate empty private bucket (0 approved source objects) |
| 6 | `customer-claim-photos` | Private (`public: false`) | `modules/admin-management/admin-issues.service.ts`, `modules/claims/claims.service.ts` | Recreate empty private bucket (2 excluded source entries) |
