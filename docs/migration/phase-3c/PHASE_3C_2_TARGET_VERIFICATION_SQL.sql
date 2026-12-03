-- ============================================================================
-- BRIGHT & WHITE — PHASE 3C.2 TARGET VERIFICATION SQL (STRICTLY READ-ONLY)
-- Target Project: ifnunfozygojtuiscrmd (https://ifnunfozygojtuiscrmd.supabase.co)
--
-- STRICTLY READ-ONLY: SELECT / WITH queries only. Zero writes, zero DDL.
-- Pair every schema & row-content hash below against the identical queries in
-- PHASE_3C_2_SOURCE_EXPORT_QUERIES.sql executed on snvfpzjovkjjdslgmwjy.
-- ============================================================================

-- ============================================================================
-- SECTION 0B-1: PRE-IMPORT EMPTY-TABLE CHECK (STAGE 1, RUNTIME CONFIG, STAGE 2)
-- Expected before Stage 1 import: target_count = 0 for all 10 Stage 1 tables.
-- ============================================================================
SELECT 'public.roles' AS table_name, 'Stage 1A' AS stage, COUNT(*) AS target_count FROM public.roles
UNION ALL SELECT 'public.permissions', 'Stage 1A', COUNT(*) FROM public.permissions
UNION ALL SELECT 'public.facilities', 'Stage 1A', COUNT(*) FROM public.facilities
UNION ALL SELECT 'public.service_categories', 'Stage 1A', COUNT(*) FROM public.service_categories
UNION ALL SELECT 'public.packages', 'Stage 1A', COUNT(*) FROM public.packages
UNION ALL SELECT 'public.role_permissions', 'Stage 1B', COUNT(*) FROM public.role_permissions
UNION ALL SELECT 'public.services', 'Stage 1B', COUNT(*) FROM public.services
UNION ALL SELECT 'public.service_prices', 'Stage 1C', COUNT(*) FROM public.service_prices
UNION ALL SELECT 'public.package_services', 'Stage 1C', COUNT(*) FROM public.package_services
UNION ALL SELECT 'public.package_service_limits', 'Stage 1C', COUNT(*) FROM public.package_service_limits
UNION ALL SELECT 'public.order_status_transitions', 'Runtime Config (1R)', COUNT(*) FROM public.order_status_transitions
UNION ALL SELECT 'public.app_version_configs', 'Runtime Config (1R)', COUNT(*) FROM public.app_version_configs
UNION ALL SELECT 'public.system_configurations', 'Runtime Config (1R)', COUNT(*) FROM public.system_configurations
UNION ALL SELECT 'public.checkout_pricing_policies', 'Runtime Config (2R - Auth)', COUNT(*) FROM public.checkout_pricing_policies
UNION ALL SELECT 'public.profiles', 'Stage 2A (BLOCKED)', COUNT(*) FROM public.profiles
UNION ALL SELECT 'public.profile_roles', 'Stage 2B (BLOCKED)', COUNT(*) FROM public.profile_roles
UNION ALL SELECT 'public.facility_employees', 'Stage 2B (BLOCKED)', COUNT(*) FROM public.facility_employees
UNION ALL SELECT 'public.drivers', 'Stage 2B (BLOCKED)', COUNT(*) FROM public.drivers
ORDER BY stage, table_name;

-- ============================================================================
-- SECTION 0B-2: COMPLETE LIVE TARGET CATALOG INSPECTION (10 STAGE 1 TABLES)
-- Compare output & per-table MD5 hashes 1:1 against SOURCE Section 2.
-- ============================================================================

-- 0B-2a. Columns (order, name, exact PostgreSQL type, nullability, default, identity/generated)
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

-- Detailed column listing (use if any columns_schema_hash differs from source)
SELECT
  c.relname AS table_name,
  a.attnum AS ordinal_position,
  a.attname AS column_name,
  format_type(a.atttypid, a.atttypmod) AS pg_type,
  NOT a.attnotnull AS is_nullable,
  pg_get_expr(ad.adbin, ad.adrelid) AS column_default,
  a.attidentity::text AS identity_kind,
  a.attgenerated::text AS generated_kind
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
ORDER BY c.relname, a.attnum;

-- 0B-2b. Constraints (Primary Keys, Unique, Foreign Keys, Check constraints)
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

-- Detailed constraint listing (use if any constraints_schema_hash differs from source)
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
ORDER BY c.relname, con.contype, con.conname;

-- 0B-2c. Indexes (all indexes on the 10 Stage 1 tables)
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

-- Detailed index listing (use if any indexes_schema_hash differs from source)
SELECT tablename AS table_name, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'roles','permissions','role_permissions','facilities',
    'service_categories','services','service_prices',
    'packages','package_services','package_service_limits'
  )
ORDER BY tablename, indexname;

-- 0B-2d. Extensions & Owned Sequence Check
SELECT extname, extversion
FROM pg_extension
WHERE extname IN ('postgis', 'pgcrypto')
ORDER BY extname;

SELECT table_name, column_name, column_default, is_identity
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'roles','permissions','role_permissions','facilities',
    'service_categories','services','service_prices',
    'packages','package_services','package_service_limits'
  )
  AND (is_identity = 'YES' OR column_default LIKE 'nextval(%')
ORDER BY table_name, column_name;

-- ============================================================================
-- SECTION 1: POST-STAGE-1 ROW COUNT & SKIP-DETECTION CHECK
-- Expected: target_count = expected_source_count for all 10 tables (431 total).
-- ============================================================================
SELECT 'public.roles' AS table_name, COUNT(*) AS target_count, 5 AS expected_source_count, (COUNT(*) = 5) AS count_match FROM public.roles
UNION ALL SELECT 'public.permissions', COUNT(*), 8, (COUNT(*) = 8) FROM public.permissions
UNION ALL SELECT 'public.role_permissions', COUNT(*), 0, (COUNT(*) = 0) FROM public.role_permissions
UNION ALL SELECT 'public.facilities', COUNT(*), 1, (COUNT(*) = 1) FROM public.facilities
UNION ALL SELECT 'public.service_categories', COUNT(*), 14, (COUNT(*) = 14) FROM public.service_categories
UNION ALL SELECT 'public.services', COUNT(*), 137, (COUNT(*) = 137) FROM public.services
UNION ALL SELECT 'public.service_prices', COUNT(*), 266, (COUNT(*) = 266) FROM public.service_prices
UNION ALL SELECT 'public.packages', COUNT(*), 0, (COUNT(*) = 0) FROM public.packages
UNION ALL SELECT 'public.package_services', COUNT(*), 0, (COUNT(*) = 0) FROM public.package_services
UNION ALL SELECT 'public.package_service_limits', COUNT(*), 0, (COUNT(*) = 0) FROM public.package_service_limits
ORDER BY table_name;

-- ============================================================================
-- SECTION 2: POST-STAGE-1 FULL ROW-CONTENT DETERMINISTIC FINGERPRINTS
-- Every migrated column is included with explicit <NULL>, UTC timestamps,
-- fixed-scale numerics, lowercase UUIDs, PostGIS EWKB hex, and deterministic
-- ORDER BY lower(id::text). Must match SOURCE Section 4 character-for-character.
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
-- SECTION 3: POST-STAGE-1 CONFLICT, FK, POSTGIS & DOMAIN INTEGRITY PROOF
-- ============================================================================
SELECT
  (SELECT COUNT(*) FROM public.services s LEFT JOIN public.service_categories sc ON sc.id = s.category_id WHERE s.category_id IS NOT NULL AND sc.id IS NULL) AS orphan_services_category,
  (SELECT COUNT(*) FROM public.service_prices sp LEFT JOIN public.services s ON s.id = sp.service_id WHERE s.id IS NULL) AS orphan_service_prices_service,
  (SELECT COUNT(*) FROM public.service_prices sp LEFT JOIN public.facilities f ON f.id = sp.facility_id WHERE sp.facility_id IS NOT NULL AND f.id IS NULL) AS orphan_service_prices_facility,
  (SELECT ROUND(COALESCE(SUM(price), 0)::numeric, 2) FROM public.service_prices) AS service_prices_sum,
  (SELECT COUNT(*) FROM public.service_prices WHERE price IS NULL OR price < 0) AS invalid_prices,
  (SELECT COUNT(*) FROM public.service_prices WHERE effective_to IS NOT NULL AND effective_to < effective_from) AS invalid_date_ranges,
  (SELECT COUNT(*) FROM public.service_categories WHERE deleted_at IS NOT NULL) AS soft_deleted_categories,
  (SELECT COUNT(*) FROM public.services WHERE deleted_at IS NOT NULL) AS soft_deleted_services,
  (SELECT COUNT(*) FROM public.facilities WHERE location IS NULL) AS facilities_null_location;

-- Unique-key conflict / duplicate check (expected: 0 for all rows)
SELECT 'roles.code' AS unique_key, COUNT(*) - COUNT(DISTINCT code) AS duplicates FROM public.roles
UNION ALL SELECT 'permissions.code', COUNT(*) - COUNT(DISTINCT code) FROM public.permissions
UNION ALL SELECT 'service_categories.name', COUNT(*) - COUNT(DISTINCT name) FROM public.service_categories
UNION ALL SELECT 'service_prices(service_id,facility_id,effective_from)',
  COUNT(*) - COUNT(DISTINCT (lower(service_id::text) || '|' || COALESCE(lower(facility_id::text), '<NULL>') || '|' || to_char(effective_from AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')))
  FROM public.service_prices;

-- PostGIS Point coordinate & EWKB verification on target facilities
SELECT
  id,
  name,
  latitude,
  longitude,
  ST_SRID(location::geometry) AS srid,
  ST_Y(location::geometry) AS geog_lat,
  ST_X(location::geometry) AS geog_lon,
  lower(encode(ST_AsEWKB(location), 'hex')) AS location_ewkb_hex
FROM public.facilities;

-- ============================================================================
-- SECTION 4: ADMIN ANALYTICS VIEWS PRIVILEGE & SECURITY_INVOKER VERIFICATION
-- Expected for all 5 views:
--   view_exists = true, security_invoker_enabled = true,
--   anon_can_select = false, authenticated_can_select = true,
--   service_role_can_select = true
-- ============================================================================
WITH expected_views(view_name) AS (
  VALUES
    ('admin_revenue_analytics'),
    ('admin_order_analytics'),
    ('admin_driver_performance'),
    ('admin_facility_performance'),
    ('admin_machine_utilization')
)
SELECT
  ev.view_name,
  (c.oid IS NOT NULL) AS view_exists,
  CASE
    WHEN c.oid IS NOT NULL THEN COALESCE('security_invoker=true' = ANY(c.reloptions), false)
    ELSE false
  END AS security_invoker_enabled,
  CASE
    WHEN c.oid IS NOT NULL THEN has_table_privilege('anon', c.oid, 'SELECT')
    ELSE false
  END AS anon_can_select,
  CASE
    WHEN c.oid IS NOT NULL THEN has_table_privilege('authenticated', c.oid, 'SELECT')
    ELSE false
  END AS authenticated_can_select,
  CASE
    WHEN c.oid IS NOT NULL THEN has_table_privilege('service_role', c.oid, 'SELECT')
    ELSE false
  END AS service_role_can_select
FROM expected_views ev
LEFT JOIN pg_namespace n
  ON n.nspname = 'public'
LEFT JOIN pg_class c
  ON c.relnamespace = n.oid
 AND c.relname = ev.view_name
 AND c.relkind = 'v'
ORDER BY ev.view_name;
