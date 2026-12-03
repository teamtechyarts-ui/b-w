-- ============================================================================
-- BRIGHT & WHITE — PHASE 3A.1: TARGET SUPABASE READ-ONLY CATALOG AUDIT
-- Project Reference: ifnunfozygojtuiscrmd
--
-- STRICTLY READ-ONLY (SELECT ONLY).
-- Safe to run on an empty OR non-empty Supabase project (queries pg_catalog /
-- information_schema rather than assuming public tables already exist).
-- Contains NO DDL, NO DML, NO PII, and NO password/secret exports.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION 01: Existing public tables, views, and estimated live row counts
-- ----------------------------------------------------------------------------
SELECT
  t.table_schema,
  t.table_name,
  t.table_type,
  COALESCE(s.n_live_tup, 0) AS estimated_live_rows
FROM information_schema.tables t
LEFT JOIN pg_stat_user_tables s
  ON s.schemaname = t.table_schema
 AND s.relname = t.table_name
WHERE t.table_schema = 'public'
ORDER BY t.table_type, t.table_name;

-- ----------------------------------------------------------------------------
-- SECTION 02: Public columns, data types, defaults, and nullability
-- ----------------------------------------------------------------------------
SELECT
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
FROM information_schema.columns c
JOIN information_schema.tables t
  ON t.table_schema = c.table_schema
 AND t.table_name = c.table_name
WHERE c.table_schema = 'public'
  AND t.table_type = 'BASE TABLE'
ORDER BY c.table_name, c.ordinal_position;

-- ----------------------------------------------------------------------------
-- SECTION 03: Primary keys, foreign keys, unique constraints, check constraints
-- ----------------------------------------------------------------------------
SELECT
  c.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  pg_get_constraintdef(con.oid) AS constraint_definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
ORDER BY c.relname, con.contype, con.conname;

-- ----------------------------------------------------------------------------
-- SECTION 04A: Installed extensions and versions
-- ----------------------------------------------------------------------------
SELECT
  e.extname AS extension_name,
  e.extversion AS installed_version,
  n.nspname AS extension_schema
FROM pg_extension e
JOIN pg_namespace n ON n.oid = e.extnamespace
ORDER BY e.extname;

-- ----------------------------------------------------------------------------
-- SECTION 04B: Availability of required extensions (postgis, pgcrypto, pg_trgm, uuid-ossp)
-- ----------------------------------------------------------------------------
SELECT
  name AS extension_name,
  default_version,
  installed_version
FROM pg_available_extensions
WHERE name IN ('postgis', 'pgcrypto', 'uuid-ossp', 'pg_trgm')
ORDER BY name;

-- ----------------------------------------------------------------------------
-- SECTION 05: Existing custom enum types in public schema
-- ----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  t.typname AS enum_name,
  e.enumsortorder AS sort_order,
  e.enumlabel AS enum_value
FROM pg_type t
JOIN pg_enum e ON e.enumtypid = t.oid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public'
ORDER BY t.typname, e.enumsortorder;

-- ----------------------------------------------------------------------------
-- SECTION 06: Existing public index definitions
-- ----------------------------------------------------------------------------
SELECT
  tablename AS table_name,
  indexname AS index_name,
  indexdef AS index_definition
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- ----------------------------------------------------------------------------
-- SECTION 07: RLS enabled and forced status on any existing public tables
-- ----------------------------------------------------------------------------
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  pg_get_userbyid(c.relowner) AS owner
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname;

-- ----------------------------------------------------------------------------
-- SECTION 08: Existing RLS policies on public schema
-- ----------------------------------------------------------------------------
SELECT
  tablename AS table_name,
  policyname AS policy_name,
  permissive,
  roles,
  cmd AS command,
  qual AS using_expression,
  with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- ----------------------------------------------------------------------------
-- SECTION 09: Existing triggers on public and auth schemas
-- ----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  t.tgname AS trigger_name,
  t.tgenabled AS enabled_mode,
  pg_get_triggerdef(t.oid) AS trigger_definition
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal
  AND n.nspname IN ('public', 'auth')
ORDER BY n.nspname, c.relname, t.tgname;

-- ----------------------------------------------------------------------------
-- SECTION 10: Existing custom functions in public schema
-- ----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS arguments,
  pg_get_function_result(p.oid) AS return_type,
  pg_get_userbyid(p.proowner) AS owner,
  p.prosecdef AS is_security_definer,
  p.proconfig AS config_settings
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname, arguments;

-- ----------------------------------------------------------------------------
-- SECTION 11A: Storage schema/table availability & storage policies (always safe)
-- Note: A missing storage schema is NOT a failed audit; record as NOT AVAILABLE.
-- ----------------------------------------------------------------------------
SELECT
  EXISTS (
    SELECT 1
    FROM information_schema.schemata
    WHERE schema_name = 'storage'
  ) AS storage_schema_exists,
  EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'storage'
      AND table_name = 'buckets'
  ) AS storage_buckets_table_exists;

SELECT
  tablename AS table_name,
  policyname AS policy_name,
  cmd AS command,
  roles
FROM pg_policies
WHERE schemaname = 'storage'
ORDER BY tablename, policyname;

-- ----------------------------------------------------------------------------
-- SECTION 11B (OPTIONAL): Existing storage buckets
-- Run ONLY if SECTION 11A reports storage_buckets_table_exists = true.
-- If storage is not provisioned, skip this section and record NOT AVAILABLE.
-- ----------------------------------------------------------------------------
SELECT
  id AS bucket_id,
  name AS bucket_name,
  public AS is_public,
  created_at
FROM storage.buckets
ORDER BY name;

-- ----------------------------------------------------------------------------
-- SECTION 12A: Target Auth schema columns (compare against source for parity)
-- ----------------------------------------------------------------------------
SELECT
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'auth'
  AND table_name IN ('users', 'identities')
ORDER BY table_name, ordinal_position;

-- ----------------------------------------------------------------------------
-- SECTION 12B: Target Auth constraints, sequences & latest migration version
-- ----------------------------------------------------------------------------
SELECT
  c.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  pg_get_constraintdef(con.oid) AS constraint_definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'auth'
  AND c.relname IN ('users', 'identities')
ORDER BY c.relname, con.contype, con.conname;

SELECT
  MAX(version) AS latest_auth_migration_version,
  COUNT(*) AS total_auth_migrations
FROM auth.schema_migrations;

-- ----------------------------------------------------------------------------
-- SECTION 13: Target Auth existing user & identity counts (NO PII)
-- ----------------------------------------------------------------------------
SELECT
  (SELECT COUNT(*) FROM auth.users) AS existing_auth_users_count,
  (SELECT COUNT(*) FROM auth.identities) AS existing_auth_identities_count;
