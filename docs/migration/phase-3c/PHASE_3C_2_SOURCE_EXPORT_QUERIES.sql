-- ============================================================================
-- BRIGHT & WHITE — PHASE 3C.2 SOURCE EXPORT & VERIFICATION QUERIES (READ-ONLY)
-- Source Project: snvfpzjovkjjdslgmwjy
--
-- STRICTLY READ-ONLY: SELECT / WITH queries only.
-- Sections 2 and 4 are 100% identical to PHASE_3C_2_TARGET_VERIFICATION_SQL.sql
-- so Source vs Target schema and full-row-content hashes compare 1:1.
-- ============================================================================

-- ============================================================================
-- SECTION 1: SOURCE ROW COUNTS (14 INCLUDED TABLES + 4 RUNTIME CONFIG TABLES)
-- ============================================================================
SELECT 'public.roles' AS table_name, COUNT(*) AS source_count, 'Stage 1A (Auth-independent)' AS migration_stage FROM public.roles
UNION ALL SELECT 'public.permissions', COUNT(*), 'Stage 1A (Auth-independent)' FROM public.permissions
UNION ALL SELECT 'public.facilities', COUNT(*), 'Stage 1A (Auth-independent)' FROM public.facilities
UNION ALL SELECT 'public.service_categories', COUNT(*), 'Stage 1A (Auth-independent)' FROM public.service_categories
UNION ALL SELECT 'public.packages', COUNT(*), 'Stage 1A (Auth-independent)' FROM public.packages
UNION ALL SELECT 'public.role_permissions', COUNT(*), 'Stage 1B (Auth-independent)' FROM public.role_permissions
UNION ALL SELECT 'public.services', COUNT(*), 'Stage 1B (Auth-independent)' FROM public.services
UNION ALL SELECT 'public.service_prices', COUNT(*), 'Stage 1C (Auth-independent)' FROM public.service_prices
UNION ALL SELECT 'public.package_services', COUNT(*), 'Stage 1C (Auth-independent)' FROM public.package_services
UNION ALL SELECT 'public.package_service_limits', COUNT(*), 'Stage 1C (Auth-independent)' FROM public.package_service_limits
UNION ALL SELECT 'public.order_status_transitions', COUNT(*), 'Runtime Config (1R - Auth-independent)' FROM public.order_status_transitions
UNION ALL SELECT 'public.app_version_configs', COUNT(*), 'Runtime Config (1R - Auth-independent)' FROM public.app_version_configs
UNION ALL SELECT 'public.system_configurations (is_secret=false)', COUNT(*), 'Runtime Config (1R - Non-secret only)' FROM public.system_configurations WHERE is_secret = false
UNION ALL SELECT 'public.checkout_pricing_policies', COUNT(*), 'Runtime Config (2R - BLOCKED on profiles)' FROM public.checkout_pricing_policies
UNION ALL SELECT 'public.profiles', COUNT(*), 'Stage 2A (BLOCKED on Auth)' FROM public.profiles
UNION ALL SELECT 'public.profile_roles', COUNT(*), 'Stage 2B (BLOCKED on Auth)' FROM public.profile_roles
UNION ALL SELECT 'public.facility_employees', COUNT(*), 'Stage 2B (BLOCKED on Auth)' FROM public.facility_employees
UNION ALL SELECT 'public.drivers', COUNT(*), 'Stage 2B (BLOCKED on Auth)' FROM public.drivers
ORDER BY migration_stage, table_name;

-- ============================================================================
-- SECTION 2: COMPLETE LIVE SOURCE CATALOG INSPECTION (10 STAGE 1 TABLES)
-- Identical to PHASE_3C_2_TARGET_VERIFICATION_SQL.sql Section 0B-2.
-- ============================================================================

-- 2a. Columns schema hash per table
WITH cols AS (
  SELECT
    c.relname AS table_name,
    a.attnum AS ordinal_position,
    a.attname AS column_name,
    format_type(a.atttypid, a.atttypmod) AS pg_type,
    NOT a.attnotnull AS is_nullable,
    COALESCE(pg_get_expr(ad.adbin, ad.adrelid), '<NULL>') AS column_default,
    COALESCE(NULLIF(a.attidentity::text, ''), 'none') AS identity_kind,
    COALESCE(NULLIF(a.attgenerated::text, ''), 'none') AS generated_kind
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND c.relname IN (
      'roles','permissions','role_permissions','facilities',
      'service_categories','services','service_prices',
      'packages','package_services','package_service_limits'
    )
)
SELECT
  table_name,
  COUNT(*) AS column_count,
  md5(string_agg(
    concat_ws('|',
      ordinal_position::text,
      column_name,
      pg_type,
      is_nullable::text,
      column_default,
      identity_kind,
      generated_kind
    ),
    E'\n' ORDER BY ordinal_position
  )) AS columns_schema_hash
FROM cols
GROUP BY table_name
ORDER BY table_name;

-- 2b. Constraints schema hash per table (PK, UNIQUE, FK, CHECK)
WITH cons AS (
  SELECT
    c.relname AS table_name,
    con.contype::text AS constraint_type,
    con.conname AS constraint_name,
    pg_get_constraintdef(con.oid, true) AS constraint_definition
  FROM pg_constraint con
  JOIN pg_class c ON c.oid = con.conrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND con.contype IN ('p', 'u', 'f', 'c')
    AND c.relname IN (
      'roles','permissions','role_permissions','facilities',
      'service_categories','services','service_prices',
      'packages','package_services','package_service_limits'
    )
)
SELECT
  table_name,
  COUNT(*) AS constraint_count,
  md5(string_agg(
    concat_ws('|', constraint_type, constraint_definition),
    E'\n' ORDER BY constraint_type, constraint_definition
  )) AS constraints_schema_hash
FROM cons
GROUP BY table_name
ORDER BY table_name;

-- 2c. Indexes schema hash per table
SELECT
  tablename AS table_name,
  COUNT(*) AS index_count,
  md5(string_agg(
    concat_ws('|', indexname, indexdef),
    E'\n' ORDER BY indexname
  )) AS indexes_schema_hash
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'roles','permissions','role_permissions','facilities',
    'service_categories','services','service_prices',
    'packages','package_services','package_service_limits'
  )
GROUP BY tablename
ORDER BY tablename;

-- ============================================================================
-- SECTION 3: SOURCE DATA INTEGRITY CHECKS (ALL 14 INCLUDED TABLES)
-- ============================================================================
SELECT
  (SELECT COUNT(*) FROM public.role_permissions rp LEFT JOIN public.roles r ON r.id = rp.role_id WHERE r.id IS NULL) AS orphan_role_permissions_role,
  (SELECT COUNT(*) FROM public.role_permissions rp LEFT JOIN public.permissions p ON p.id = rp.permission_id WHERE p.id IS NULL) AS orphan_role_permissions_perm,
  (SELECT COUNT(*) FROM public.services s LEFT JOIN public.service_categories sc ON sc.id = s.category_id WHERE s.category_id IS NOT NULL AND sc.id IS NULL) AS orphan_services_category,
  (SELECT COUNT(*) FROM public.service_prices sp LEFT JOIN public.services s ON s.id = sp.service_id WHERE s.id IS NULL) AS orphan_service_prices_service,
  (SELECT COUNT(*) FROM public.service_prices sp LEFT JOIN public.facilities f ON f.id = sp.facility_id WHERE sp.facility_id IS NOT NULL AND f.id IS NULL) AS orphan_service_prices_facility,
  (SELECT COUNT(*) FROM public.package_services ps LEFT JOIN public.packages pk ON pk.id = ps.package_id WHERE pk.id IS NULL) AS orphan_pkg_services_pkg,
  (SELECT COUNT(*) FROM public.package_services ps LEFT JOIN public.services s ON s.id = ps.service_id WHERE s.id IS NULL) AS orphan_pkg_services_svc,
  (SELECT COUNT(*) FROM public.package_service_limits psl LEFT JOIN public.packages pk ON pk.id = psl.package_id WHERE pk.id IS NULL) AS orphan_pkg_limits_pkg,
  (SELECT COUNT(*) FROM public.package_service_limits psl LEFT JOIN public.services s ON s.id = psl.service_id WHERE s.id IS NULL) AS orphan_pkg_limits_svc,
  (SELECT COUNT(*) FROM public.profiles p LEFT JOIN auth.users u ON u.id = p.id WHERE u.id IS NULL) AS orphan_profiles_auth,
  (SELECT COUNT(*) FROM public.profile_roles pr LEFT JOIN public.profiles p ON p.id = pr.profile_id WHERE p.id IS NULL) AS orphan_profile_roles_profile,
  (SELECT COUNT(*) FROM public.profile_roles pr LEFT JOIN public.roles r ON r.id = pr.role_id WHERE r.id IS NULL) AS orphan_profile_roles_role,
  (SELECT COUNT(*) FROM public.facility_employees fe LEFT JOIN public.facilities f ON f.id = fe.facility_id WHERE f.id IS NULL) AS orphan_fe_facility,
  (SELECT COUNT(*) FROM public.facility_employees fe LEFT JOIN public.profiles p ON p.id = fe.profile_id WHERE p.id IS NULL) AS orphan_fe_profile,
  (SELECT COUNT(*) FROM public.drivers d LEFT JOIN public.profiles p ON p.id = d.profile_id WHERE p.id IS NULL) AS orphan_drivers_profile,
  (SELECT ROUND(COALESCE(SUM(price), 0)::numeric, 2) FROM public.service_prices) AS service_prices_sum,
  (SELECT COUNT(*) FROM public.service_prices WHERE price IS NULL OR price < 0) AS invalid_price_rows,
  (SELECT COUNT(*) FROM public.service_prices WHERE effective_to IS NOT NULL AND effective_to < effective_from) AS invalid_price_date_ranges,
  (SELECT COUNT(*) FROM public.service_categories WHERE deleted_at IS NOT NULL) AS soft_deleted_categories,
  (SELECT COUNT(*) FROM public.services WHERE deleted_at IS NOT NULL) AS soft_deleted_services,
  (SELECT COUNT(*) FROM public.facilities WHERE location IS NULL) AS facilities_null_location;

-- ============================================================================
-- SECTION 4: FULL ROW-CONTENT DETERMINISTIC FINGERPRINTS (6 NON-EMPTY TABLES)
-- Identical to PHASE_3C_2_TARGET_VERIFICATION_SQL.sql Section 2.
-- ============================================================================
SELECT
  'roles' AS table_name,
  COUNT(*) AS row_count,
  md5(COALESCE(string_agg(lower(id::text), ',' ORDER BY lower(id::text)), '')) AS pk_hash,
  md5(COALESCE(string_agg(
    md5(concat_ws('|',
      COALESCE(lower(id::text), '<NULL>'),
      COALESCE(code, '<NULL>'),
      COALESCE(name, '<NULL>'),
      COALESCE(description, '<NULL>')
    )),
    ',' ORDER BY lower(id::text)
  ), '')) AS full_content_hash
FROM public.roles

UNION ALL
SELECT
  'permissions',
  COUNT(*),
  md5(COALESCE(string_agg(lower(id::text), ',' ORDER BY lower(id::text)), '')),
  md5(COALESCE(string_agg(
    md5(concat_ws('|',
      COALESCE(lower(id::text), '<NULL>'),
      COALESCE(code, '<NULL>'),
      COALESCE(name, '<NULL>'),
      COALESCE(description, '<NULL>')
    )),
    ',' ORDER BY lower(id::text)
  ), ''))
FROM public.permissions

UNION ALL
SELECT
  'facilities',
  COUNT(*),
  md5(COALESCE(string_agg(lower(id::text), ',' ORDER BY lower(id::text)), '')),
  md5(COALESCE(string_agg(
    md5(concat_ws('|',
      COALESCE(lower(id::text), '<NULL>'),
      COALESCE(name, '<NULL>'),
      COALESCE(address, '<NULL>'),
      COALESCE(to_char(latitude, 'FM999999990.0000000'), '<NULL>'),
      COALESCE(to_char(longitude, 'FM999999990.0000000'), '<NULL>'),
      COALESCE(lower(encode(ST_AsEWKB(location), 'hex')), '<NULL>'),
      COALESCE(is_active::text, '<NULL>'),
      COALESCE(to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), '<NULL>'),
      COALESCE(to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), '<NULL>')
    )),
    ',' ORDER BY lower(id::text)
  ), ''))
FROM public.facilities

UNION ALL
SELECT
  'service_categories',
  COUNT(*),
  md5(COALESCE(string_agg(lower(id::text), ',' ORDER BY lower(id::text)), '')),
  md5(COALESCE(string_agg(
    md5(concat_ws('|',
      COALESCE(lower(id::text), '<NULL>'),
      COALESCE(name, '<NULL>'),
      COALESCE(description, '<NULL>'),
      COALESCE(is_active::text, '<NULL>'),
      COALESCE(to_char(deleted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), '<NULL>')
    )),
    ',' ORDER BY lower(id::text)
  ), ''))
FROM public.service_categories

UNION ALL
SELECT
  'services',
  COUNT(*),
  md5(COALESCE(string_agg(lower(id::text), ',' ORDER BY lower(id::text)), '')),
  md5(COALESCE(string_agg(
    md5(concat_ws('|',
      COALESCE(lower(id::text), '<NULL>'),
      COALESCE(lower(category_id::text), '<NULL>'),
      COALESCE(name, '<NULL>'),
      COALESCE(description, '<NULL>'),
      COALESCE(pricing_unit, '<NULL>'),
      COALESCE(is_active::text, '<NULL>'),
      COALESCE(to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), '<NULL>'),
      COALESCE(to_char(deleted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), '<NULL>')
    )),
    ',' ORDER BY lower(id::text)
  ), ''))
FROM public.services

UNION ALL
SELECT
  'service_prices',
  COUNT(*),
  md5(COALESCE(string_agg(lower(id::text), ',' ORDER BY lower(id::text)), '')),
  md5(COALESCE(string_agg(
    md5(concat_ws('|',
      COALESCE(lower(id::text), '<NULL>'),
      COALESCE(lower(service_id::text), '<NULL>'),
      COALESCE(lower(facility_id::text), '<NULL>'),
      COALESCE(to_char(price, 'FM999999999990.00'), '<NULL>'),
      COALESCE(to_char(effective_from AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), '<NULL>'),
      COALESCE(to_char(effective_to AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), '<NULL>')
    )),
    ',' ORDER BY lower(id::text)
  ), ''))
FROM public.service_prices
ORDER BY table_name;

-- ============================================================================
-- SECTION 5: RUNTIME CONFIGURATION SAFE METADATA AUDIT (NO SECRETS EXPOSED)
-- ============================================================================
SELECT
  config_key,
  is_secret,
  (updated_by IS NOT NULL) AS has_updated_by_profile_fk,
  updated_at
FROM public.system_configurations
ORDER BY config_key;

SELECT
  COUNT(*) AS total_policies,
  COUNT(created_by) AS policies_with_profile_fk
FROM public.checkout_pricing_policies;
