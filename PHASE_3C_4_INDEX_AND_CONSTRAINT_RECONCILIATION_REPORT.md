# Bright & White — Phase 3C.4 Index and Constraint Reconciliation Report

- **Date**: 2026-11-28
- **Target Supabase Project**: `ifnunfozygojtuiscrmd`
- **Audit Mode**: **STRICTLY READ-ONLY** — Zero SQL executed, zero database modifications, zero indexes created/renamed/dropped, zero foreign keys dropped/modified, zero application code modified.
- **Final Decision**: **`BLOCKED`** — *All 5 foreign keys on `public.package_usage` are verified as intended, and canonical indexes + backend query patterns are fully audited. However, actual target `pg_indexes` output from `ifnunfozygojtuiscrmd` was not supplied in this session, so index equivalence cannot be confirmed without inventing target results. Run the read-only Section 8 query on `ifnunfozygojtuiscrmd` and supply the output to finalize index reconciliation.*

---

## 1. Canonical Migration Index Definitions

Extracted verbatim from [PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql#L225-L238) for the 8 requested tables (all non-unique B-tree indexes; primary-key unique indexes are created implicitly by `PRIMARY KEY (id)`):

| # | Table | Canonical Index Name | Indexed Columns & Ordering | Unique? |
|---:|---|---|---|---|
| 1 | `public.offers` | `idx_offers_active_name` | `(is_active ASC, name ASC)` | No |
| 2 | `public.offer_redemptions` | `idx_offer_redemptions_offer_created` | `(offer_id ASC, created_at DESC)` | No |
| 3 | `public.offer_redemptions` | `idx_offer_redemptions_order` | `(order_id ASC)` | No |
| 4 | `public.package_subscriptions` | `idx_package_subscriptions_pkg_started` | `(package_id ASC, started_at DESC)` | No |
| 5 | `public.package_subscriptions` | `idx_package_subscriptions_paid_at` | `(paid_at DESC)` | No |
| 6 | `public.package_usage` | `idx_package_usage_sub_created` | `(subscription_id ASC, created_at DESC)` | No |
| 7 | `public.referrals` | `idx_referrals_created` | `(created_at DESC)` | No |
| 8 | `public.loyalty_point_transactions` | `idx_loyalty_point_tx_customer_created` | `(customer_id ASC, created_at DESC)` | No |
| 9 | `public.admin_growth_audit` | `idx_admin_growth_audit_created` | `(created_at DESC)` | No |
| 10 | `public.admin_activity_logs` | `idx_admin_activity_logs_created` | `(created_at DESC)` | No |

*(Note: `PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql` also defines 3 indexes on `admin_catalogue_audit`, `admin_staff_action_audit`, and `financial_audit_logs`, totaling 13 non-PK indexes.)*

---

## 2. Actual Target Index Definitions (`ifnunfozygojtuiscrmd`)

- **Verified Fact**: No live `pg_indexes` output from `ifnunfozygojtuiscrmd` was supplied in this request or saved in the repository.
- **No Fabricated Results**: Per strict read-only rules, actual target index names and definitions are **not** assumed or invented. Run Section 8 Query #1 in the `ifnunfozygojtuiscrmd` SQL Editor to capture the exact target `pg_indexes` rows.

---

## 3. Index Equivalence Matrix

Because actual target `pg_indexes` definitions were not supplied, all 10 canonical indexes are classified as **`NEEDS_REVIEW`** until target `pg_indexes` output is provided and compared by **indexed columns, ordering, and uniqueness** (not index name alone):

| # | Table | Expected Canonical Index | Expected Columns / Order | Target Status | Classification |
|---:|---|---|---|---|---|
| 1 | `offers` | `idx_offers_active_name` | `(is_active, name)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |
| 2 | `offer_redemptions` | `idx_offer_redemptions_offer_created` | `(offer_id, created_at DESC)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |
| 3 | `offer_redemptions` | `idx_offer_redemptions_order` | `(order_id)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |
| 4 | `package_subscriptions` | `idx_package_subscriptions_pkg_started` | `(package_id, started_at DESC)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |
| 5 | `package_subscriptions` | `idx_package_subscriptions_paid_at` | `(paid_at DESC)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |
| 6 | `package_usage` | `idx_package_usage_sub_created` | `(subscription_id, created_at DESC)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |
| 7 | `referrals` | `idx_referrals_created` | `(created_at DESC)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |
| 8 | `loyalty_point_transactions` | `idx_loyalty_point_tx_customer_created` | `(customer_id, created_at DESC)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |
| 9 | `admin_growth_audit` | `idx_admin_growth_audit_created` | `(created_at DESC)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |
| 10 | `admin_activity_logs` | `idx_admin_activity_logs_created` | `(created_at DESC)` | *Target `pg_indexes` not supplied* | **`NEEDS_REVIEW`** |

---

## 4. Foreign Key Reconciliation (`public.package_usage`) — **VERIFIED**

All **5** validated foreign keys observed on target `public.package_usage` are **explicitly defined** in [PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql](file:///D:/techyArts/B-W/docs/migration/phase-3c/PHASE_3C_4_MISSING_ADMIN_SCHEMA.sql#L118-L129), match live source (`snvfpzjovkjjdslgmwjy`), and are actively used by the NestJS backend:

| # | Column | Referenced Target | Nullability | Present in Canonical SQL? | Used by Backend? |
|---:|---|---|---|---|---|
| 1 | `subscription_id` | `public.package_subscriptions(id)` | `NOT NULL` | **YES** (line 120) | `packages.service.ts:59,92` |
| 2 | `service_id` | `public.services(id)` | `NOT NULL` | **YES** (line 121) | `packages.service.ts:59,92`, `admin-catalogue.service.ts:243` |
| 3 | `order_id` | `public.orders(id)` | Nullable | **YES** (line 122) | `packages.service.ts:59` |
| 4 | `customer_id` | `public.customers(id)` | Nullable | **YES** (line 125) | `packages.service.ts:59,136` |
| 5 | `package_service_id` | `public.package_services(id)` | Nullable | **YES** (line 126) | `packages.service.ts:136` (`.select('*,package_services(*)')`) |

- **Verdict**: All **5** foreign keys were **100% intended**. Do **not** drop or alter any foreign key. Updating any verification expectation for `package_usage` `fk_count` from `4` to **`5`** is fully supported by both the canonical migration and application schema.

---

## 5. Application Query Compatibility (Verified from `backend/src/modules/`)

| Table | Verified Backend Queries (File:Line) | Covered by Canonical Indexes? |
|---|---|---|
| `offers` | `growth.service.ts:21` (`.eq('is_active', true).order('name')`), `growth.service.ts:6` (`.ilike('coupon_code', ...).eq('is_active', true)`), `admin-growth.service.ts:48` (`.order('name')`) | **Partial** — `(is_active, name)` covers listing; `coupon_code` lookup has no index (small table) |
| `offer_redemptions` | `admin-growth.service.ts:70` (`.order('created_at', desc)`), `:101-102,165` (`.eq('offer_id', ...)`), `analytics-reports.service.ts:75` (range on `created_at`) | **Mostly covered** — `(offer_id, created_at DESC)` covers per-offer counts; global `created_at` range scans without `offer_id` |
| `package_subscriptions` | `admin-growth.service.ts:71,341` (`.eq('package_id', ...)`, `.order('started_at', desc)`), `analytics-reports.service.ts:77` (range on `paid_at`), `packages.service.ts:55` (`.eq('customer_id', ...).order('started_at', desc)`) | **Partial** — `package_id` & `paid_at` covered; customer lookup by `customer_id` has no leading index |
| `package_usage` | `packages.service.ts:92` (`.eq('subscription_id', ...).is('reversed_at', null)`), `:59,136` (`.eq('customer_id', ...)`), `admin-catalogue.service.ts:243` (`.eq('service_id', ...)`), `analytics-reports.service.ts:78` (range on `created_at`) | **Partial** — `(subscription_id, created_at DESC)` covered; `customer_id` and `service_id` filters have no index |
| `referrals` | `admin-growth.service.ts:75` & `analytics-reports.service.ts:79` (range/order on `created_at`), `growth.service.ts:39` (`.eq('referrer_customer_id', ...).order('created_at', desc)`) | **Partial** — global `created_at` covered; per-customer `referrer_customer_id` lookup has no index |
| `loyalty_point_transactions` | `growth.service.ts:54` (`.eq('customer_id', ...)`), `admin-growth.service.ts:76` & `analytics-reports.service.ts:76` (global `created_at` range/order) | **Partial** — per-customer `(customer_id, created_at DESC)` covered; global `created_at` range has no leading index |
| `admin_growth_audit` | `admin-growth.service.ts:77` & `analytics-reports.service.ts:9,183` (range/order on `created_at`) | **Covered** (`idx_admin_growth_audit_created`) |
| `admin_activity_logs` | `staff.service.ts:22`, `production.service.ts:34` (insert-only today) | **Covered** (`idx_admin_activity_logs_created`) |

---

## 6. Genuine Missing Performance Indexes (Advisory Only — Do Not Create Yet)

These are genuine query-driven index candidates (distinct from index-name mismatches) to evaluate only if table volumes grow:

1. `public.package_subscriptions (customer_id, started_at DESC)` — supports `packages.service.ts:55`.
2. `public.package_usage (customer_id)` and `public.package_usage (service_id)` — supports `packages.service.ts:59,136` and `admin-catalogue.service.ts:243`.
3. `public.referrals (referrer_customer_id, created_at DESC)` — supports `growth.service.ts:39`.
4. `public.loyalty_point_transactions (created_at DESC)` — supports `admin-growth.service.ts:76` and `analytics-reports.service.ts:76`.
5. `public.offers (lower(coupon_code)) WHERE is_active = true` — supports `growth.service.ts:6`.

---

## 7. Recommended Minimal Correction

1. **Immediate (Read-Only)**: Run Section 8 below in the `ifnunfozygojtuiscrmd` SQL Editor and share the output so Section 3 can be finalized with exact `PRESENT` / `EQUIVALENT` / `MISSING` classifications.
2. **Verification Expectation Update Only**: Keep `package_usage` expected `fk_count = 5` (never drop any of the 5 FKs). Do **not** create duplicate indexes merely to match canonical index names if functionally equivalent indexes already exist on target.

---

## 8. Updated Read-Only Verification SQL (Column-Based Index & FK Reconciliation)

Run in **TARGET (`ifnunfozygojtuiscrmd`) SQL Editor** (strictly read-only):

```sql
-- 1. Inspect ALL actual target indexes (names, uniqueness, exact column definitions) on the 8 tables
SELECT
  i.tablename AS table_name,
  i.indexname AS index_name,
  ix.indisunique AS is_unique,
  ix.indisprimary AS is_primary,
  i.indexdef AS index_definition
FROM pg_indexes i
JOIN pg_class c ON c.relname = i.indexname
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = i.schemaname
JOIN pg_index ix ON ix.indexrelid = c.oid
WHERE i.schemaname = 'public'
  AND i.tablename IN (
    'offers','offer_redemptions','package_subscriptions','package_usage',
    'referrals','loyalty_point_transactions','admin_growth_audit','admin_activity_logs'
  )
ORDER BY i.tablename, ix.indisprimary DESC, i.indexname;

-- 2. Verify all 5 intended foreign keys on public.package_usage
SELECT
  con.conname AS constraint_name,
  con.convalidated AS is_validated,
  pg_get_constraintdef(con.oid, true) AS constraint_definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'package_usage'
  AND con.contype = 'f'
ORDER BY con.conname;
```
