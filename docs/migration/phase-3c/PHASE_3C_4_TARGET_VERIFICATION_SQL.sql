-- ============================================================================
-- BRIGHT & WHITE — PHASE 3C.4 TARGET VERIFICATION SQL (STRICTLY READ-ONLY)
-- Target Project: ifnunfozygojtuiscrmd (https://ifnunfozygojtuiscrmd.supabase.co)
--
-- STRICTLY READ-ONLY: SELECT / WITH queries only. Zero writes, zero DDL.
-- Every section uses a VALUES CTE + LEFT JOIN so missing tables, columns,
-- policies, or indexes explicitly appear as false (never silently omitted).
-- ============================================================================

-- ============================================================================
-- SECTION 1: ALL 12 EXPECTED TABLES (EXISTENCE, RLS, POLICY DETAILS, PRIVILEGES)
-- Expected access model for all 12 rows:
--   table_exists = true, rls_enabled = true,
--   policy_exists = true, policy_roles_ok = true ({authenticated}),
--   policy_cmd_ok = true (ALL), policy_permissive_ok = true (PERMISSIVE),
--   policy_using_ok = true (references is_admin_or_manager()),
--   policy_with_check_ok = true (references is_admin_or_manager()),
--   anon_select/insert/update/delete = false (all 4 must be false),
--   auth_select/insert/update/delete = true (subject to RLS admin policy),
--   svc_select/insert/update/delete  = true (trusted server-side role).
-- Flag any unexpected privilege or policy result for manual review.
-- ============================================================================
WITH expected_tables(table_name) AS (
  VALUES
    ('offers'),
    ('offer_redemptions'),
    ('package_subscriptions'),
    ('package_usage'),
    ('referrals'),
    ('loyalty_point_transactions'),
    ('admin_growth_settings'),
    ('admin_catalogue_audit'),
    ('admin_growth_audit'),
    ('admin_staff_action_audit'),
    ('financial_audit_logs'),
    ('admin_activity_logs')
)
SELECT
  et.table_name,
  (c.oid IS NOT NULL) AS table_exists,
  COALESCE(c.relrowsecurity, false) AS rls_enabled,
  (p.policyname IS NOT NULL) AS policy_exists,
  p.roles AS policy_roles,
  COALESCE(p.roles = ARRAY['authenticated']::name[], false) AS policy_roles_ok,
  p.cmd AS policy_cmd,
  COALESCE(p.cmd = 'ALL', false) AS policy_cmd_ok,
  p.permissive AS policy_permissive,
  COALESCE(p.permissive = 'PERMISSIVE', false) AS policy_permissive_ok,
  p.qual AS policy_using_expr,
  COALESCE(p.qual LIKE '%is_admin_or_manager()%', false) AS policy_using_ok,
  p.with_check AS policy_with_check_expr,
  COALESCE(p.with_check LIKE '%is_admin_or_manager()%', false) AS policy_with_check_ok,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('anon', c.oid, 'SELECT') ELSE false END AS anon_select,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('anon', c.oid, 'INSERT') ELSE false END AS anon_insert,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('anon', c.oid, 'UPDATE') ELSE false END AS anon_update,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('anon', c.oid, 'DELETE') ELSE false END AS anon_delete,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('authenticated', c.oid, 'SELECT') ELSE false END AS auth_select,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('authenticated', c.oid, 'INSERT') ELSE false END AS auth_insert,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('authenticated', c.oid, 'UPDATE') ELSE false END AS auth_update,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('authenticated', c.oid, 'DELETE') ELSE false END AS auth_delete,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('service_role', c.oid, 'SELECT') ELSE false END AS svc_select,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('service_role', c.oid, 'INSERT') ELSE false END AS svc_insert,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('service_role', c.oid, 'UPDATE') ELSE false END AS svc_update,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('service_role', c.oid, 'DELETE') ELSE false END AS svc_delete
FROM expected_tables et
LEFT JOIN pg_namespace n
  ON n.nspname = 'public'
LEFT JOIN pg_class c
  ON c.relnamespace = n.oid
 AND c.relname = et.table_name
 AND c.relkind = 'r'
LEFT JOIN pg_policies p
  ON p.schemaname = 'public'
 AND p.tablename = et.table_name
 AND p.policyname = 'admin_manage_' || et.table_name
ORDER BY et.table_name;

-- ============================================================================
-- SECTION 2: THREE EXPECTED COLUMN ADDITIONS ON EXISTING TARGET TABLES
-- Expected: column_exists = true for all 3 rows;
--   facilities.latitude  -> numeric(10,7), is_nullable = YES
--   facilities.longitude -> numeric(10,7), is_nullable = YES
--   facility_employees.employee_role -> text, is_nullable = NO
-- ============================================================================
WITH expected_columns(table_name, column_name) AS (
  VALUES
    ('facilities', 'latitude'),
    ('facilities', 'longitude'),
    ('facility_employees', 'employee_role')
)
SELECT
  ec.table_name,
  ec.column_name,
  (a.attnum IS NOT NULL) AS column_exists,
  CASE WHEN a.attnum IS NOT NULL THEN format_type(a.atttypid, a.atttypmod) ELSE NULL END AS pg_type,
  CASE WHEN a.attnum IS NOT NULL THEN (NOT a.attnotnull) ELSE NULL END AS is_nullable,
  CASE WHEN a.attnum IS NOT NULL THEN pg_get_expr(ad.adbin, ad.adrelid) ELSE NULL END AS column_default
FROM expected_columns ec
LEFT JOIN pg_namespace n
  ON n.nspname = 'public'
LEFT JOIN pg_class c
  ON c.relnamespace = n.oid
 AND c.relname = ec.table_name
 AND c.relkind = 'r'
LEFT JOIN pg_attribute a
  ON a.attrelid = c.oid
 AND a.attname = ec.column_name
 AND a.attnum > 0
 AND NOT a.attisdropped
LEFT JOIN pg_attrdef ad
  ON ad.adrelid = a.attrelid
 AND ad.adnum = a.attnum
ORDER BY ec.table_name, ec.column_name;

-- ============================================================================
-- SECTION 3: EXPECTED INDEXES PRESENCE (13 INDEXES)
-- Expected: index_exists = true for all 13 rows.
-- ============================================================================
WITH expected_indexes(table_name, index_name) AS (
  VALUES
    ('offers', 'idx_offers_active_name'),
    ('offer_redemptions', 'idx_offer_redemptions_offer_created'),
    ('offer_redemptions', 'idx_offer_redemptions_order'),
    ('package_subscriptions', 'idx_package_subscriptions_pkg_started'),
    ('package_subscriptions', 'idx_package_subscriptions_paid_at'),
    ('package_usage', 'idx_package_usage_sub_created'),
    ('referrals', 'idx_referrals_created'),
    ('loyalty_point_transactions', 'idx_loyalty_point_tx_customer_created'),
    ('admin_catalogue_audit', 'idx_admin_catalogue_audit_created'),
    ('admin_growth_audit', 'idx_admin_growth_audit_created'),
    ('admin_staff_action_audit', 'idx_admin_staff_action_audit_target_created'),
    ('financial_audit_logs', 'idx_financial_audit_logs_created'),
    ('admin_activity_logs', 'idx_admin_activity_logs_created')
)
SELECT
  ei.table_name,
  ei.index_name,
  (i.indexname IS NOT NULL) AS index_exists
FROM expected_indexes ei
LEFT JOIN pg_indexes i
  ON i.schemaname = 'public'
 AND i.tablename = ei.table_name
 AND i.indexname = ei.index_name
ORDER BY ei.table_name, ei.index_name;

-- ============================================================================
-- SECTION 4: PRIMARY KEY & FOREIGN KEY CONSTRAINT PRESENCE ON ALL 12 TABLES
-- ============================================================================
WITH expected_tables(table_name) AS (
  VALUES
    ('offers'),
    ('offer_redemptions'),
    ('package_subscriptions'),
    ('package_usage'),
    ('referrals'),
    ('loyalty_point_transactions'),
    ('admin_growth_settings'),
    ('admin_catalogue_audit'),
    ('admin_growth_audit'),
    ('admin_staff_action_audit'),
    ('financial_audit_logs'),
    ('admin_activity_logs')
)
SELECT
  et.table_name,
  COUNT(con.oid) FILTER (WHERE con.contype = 'p') AS pk_count,
  COUNT(con.oid) FILTER (WHERE con.contype = 'f') AS fk_count
FROM expected_tables et
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = et.table_name AND c.relkind = 'r'
LEFT JOIN pg_constraint con ON con.conrelid = c.oid
GROUP BY et.table_name
ORDER BY et.table_name;

-- ============================================================================
-- SECTION 5: CHECKOUT_PRICING_POLICIES ROW COUNT & EXACT RECORD IDENTITY
-- ============================================================================
SELECT
  COUNT(*) AS total_policies,
  COUNT(*) FILTER (WHERE effective_from <= now()) AS active_policies,
  COUNT(*) FILTER (WHERE created_by IS NULL) AS auth_independent_policies
FROM public.checkout_pricing_policies;

SELECT
  id,
  pickup_delivery_fee,
  free_delivery_threshold,
  gst_rate_percent,
  minimum_order_amount,
  effective_from,
  created_by
FROM public.checkout_pricing_policies
ORDER BY effective_from DESC;

-- ============================================================================
-- SECTION 6: TARGET TABLE CATALOG AND SERVICE ROLE PRIVILEGE VERIFICATION
-- Verifies PostgreSQL catalog existence in public and service_role SELECT
-- privileges only. This does NOT prove PostgREST schema-cache visibility;
-- actual API visibility must be verified via runtime endpoint tests after
-- NOTIFY pgrst, 'reload schema';.
-- ============================================================================
WITH expected_tables(table_name) AS (
  VALUES
    ('offers'),
    ('offer_redemptions'),
    ('package_subscriptions'),
    ('package_usage'),
    ('referrals'),
    ('loyalty_point_transactions'),
    ('admin_growth_settings'),
    ('admin_catalogue_audit'),
    ('admin_growth_audit'),
    ('admin_staff_action_audit'),
    ('financial_audit_logs'),
    ('admin_activity_logs')
)
SELECT
  et.table_name,
  (c.oid IS NOT NULL) AS in_public_catalog,
  CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('service_role', c.oid, 'SELECT') ELSE false END AS service_role_can_select
FROM expected_tables et
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = et.table_name AND c.relkind = 'r'
ORDER BY et.table_name;
