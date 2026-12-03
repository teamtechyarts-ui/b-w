-- ============================================================================
-- BRIGHT & WHITE — PHASE 3C.2 TARGET IMPORT SQL (STAGE 1: AUTH-INDEPENDENT ONLY)
-- Target Project: ifnunfozygojtuiscrmd (https://ifnunfozygojtuiscrmd.supabase.co)
-- Source Snapshot: snvfpzjovkjjdslgmwjy (read-only verified export)
--
-- INCLUDED (Stage 1 — 10 Auth-independent tables, 431 total rows):
--   1. public.roles (5 rows)
--   2. public.permissions (8 rows)
--   3. public.facilities (1 row, with PostGIS EWKB geography(Point,4326))
--   4. public.service_categories (14 rows)
--   5. public.packages (0 rows)
--   6. public.role_permissions (0 rows)
--   7. public.services (137 rows, incl. 1 soft-deleted row)
--   8. public.service_prices (266 rows, SUM(price) = 46511.00)
--   9. public.package_services (0 rows)
--  10. public.package_service_limits (0 rows)
--
-- STRICTLY EXCLUDED / BLOCKED (Stage 2 — Auth-dependent):
--   - auth.users (54) & auth.identities (59): BLOCKED pending Supabase Support
--   - public.profiles (54): BLOCKED (FK -> auth.users.id)
--   - public.profile_roles (25): BLOCKED (FK -> profiles.id)
--   - public.facility_employees (1): BLOCKED (FK -> profiles.id)
--   - public.drivers (5): BLOCKED (FK -> profiles.id)
--
-- SAFETY & CONFLICT-DETECTION GUARANTEES (NOT APPROVED FOR EXECUTION YET):
--   - FOR MANUAL OWNER REVIEW ONLY — DO NOT EXECUTE UNTIL STAGE 0B PASSES.
--   - Wrapped in a single atomic BEGIN ... COMMIT transaction.
--   - Uses ON CONFLICT (id) DO NOTHING to prevent overwriting existing rows.
--     IMPORTANT: ON CONFLICT (id) DO NOTHING only suppresses primary-key (id)
--     conflicts; any secondary unique-key conflict (e.g., roles.code,
--     permissions.code, service_categories.name, service_prices tuple) raises
--     PostgreSQL 23505 and rolls back the entire transaction.
--   - Because ON CONFLICT (id) DO NOTHING could silently skip a row if a table
--     were non-empty, you MUST run PHASE_3C_2_TARGET_VERIFICATION_SQL.sql:
--       (a) BEFORE import (Stage 0B: prove all 10 tables have 0 rows + matching
--           live columns/constraints/indexes), and
--       (b) AFTER import (Sections 1–3: prove exact counts = 431, matching
--           pk_hash, matching full_content_hash across EVERY column, and 0
--           unique-key duplicates or FK orphans).
--   - Zero DELETE/TRUNCATE/UPDATE/DDL statements, zero Auth/Storage writes,
--     zero placeholders.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- STAGE 1A: ROOT TABLES (0 FK DEPENDENCIES)
-- ----------------------------------------------------------------------------

-- roles (5 rows)
INSERT INTO public.roles (id, code, name, description) VALUES
  ('43273dcb-6013-48fe-b107-8c3dfd1f85b9'::uuid, 'facility_employee', 'Facility Employee', 'Facility processing access'),
  ('4c63c0bf-230e-485c-b7fd-b4dfdc22c85d'::uuid, 'customer', 'Customer', 'Customer application access'),
  ('69fb4270-8f92-4421-ad2b-3df3b192872d'::uuid, 'driver', 'Driver', 'Pickup and delivery access'),
  ('948c1d2a-7ad4-4bdb-9677-129e5f073e43'::uuid, 'manager', 'Manager', 'Operational management'),
  ('dc9e4514-2d41-4c08-9b2f-576c78edf3e6'::uuid, 'admin', 'Administrator', 'Full system control')
ON CONFLICT (id) DO NOTHING;

-- permissions (8 rows)
INSERT INTO public.permissions (id, code, name, description) VALUES
  ('09bfc32f-ffd1-4d2f-ac66-11432f7e0571'::uuid, 'refunds.approve', 'Approve refunds', NULL),
  ('3682f318-02c5-4b43-ad4e-0a2e2d88fa40'::uuid, 'analytics.read', 'Read analytics', NULL),
  ('3aa72cec-b615-4651-99f4-49fb1fe56834'::uuid, 'orders.read', 'Read orders', NULL),
  ('5e2cb593-20c3-44ec-9234-a45444aecb63'::uuid, 'drivers.manage', 'Manage drivers', NULL),
  ('7f03be75-a080-4e4d-948d-3a2227a5ea17'::uuid, 'facilities.manage', 'Manage facilities', NULL),
  ('adbdfec2-e349-4f77-baa0-9e97d0ff01cd'::uuid, 'services.manage', 'Manage services and pricing', NULL),
  ('e8a7523d-93df-4252-8441-50935f56fd35'::uuid, 'orders.manage', 'Manage orders', NULL),
  ('fe6e1a78-e566-4d41-9dd8-8c943dff0653'::uuid, 'users.manage', 'Manage users', NULL)
ON CONFLICT (id) DO NOTHING;

-- facilities (1 rows)
INSERT INTO public.facilities (id, name, address, latitude, longitude, location, is_active, created_at, updated_at) VALUES
  ('e439908d-07ef-4ba2-b208-3b8d8423ce56'::uuid, 'hythnagar', 'haythnagar', 17.3328127, 78.5795357, '0101000020E61000005397E71C17A5534087318E3633553140'::public.geography, TRUE, '2026-09-29T11:29:33.664666+00:00'::timestamptz, '2026-10-03T06:29:30.075008+00:00'::timestamptz)
ON CONFLICT (id) DO NOTHING;

-- service_categories (14 rows)
INSERT INTO public.service_categories (id, name, description, is_active, deleted_at) VALUES
  ('043b24a6-fe18-466b-8bd0-057bb85d7b12'::uuid, 'Premium Care Updated TC8862', 'Updated description for test verification', TRUE, NULL),
  ('2587c97e-5fbd-465b-82a0-78f30bb02e27'::uuid, 'Premium Laundry', 'Premium garment washing and finishing', TRUE, NULL),
  ('2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Wash & Iron', 'Item-wise washing and ironing', TRUE, NULL),
  ('2de7a610-4dca-44ef-bf5d-512000b09eb6'::uuid, 'Test Cat Direct 1790760191965', 'Test Category Description', FALSE, NULL),
  ('5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Add-On Services', 'Optional garment and laundry care add-ons', TRUE, NULL),
  ('8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Steam Ironing', 'Professional steam ironing', TRUE, NULL),
  ('91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Dry Cleaning', 'Professional dry-cleaning services', TRUE, NULL),
  ('a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Shoe Cleaning', 'Professional shoe cleaning and restoration', TRUE, NULL),
  ('ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Household & Linen Care', 'Bedding, linen, curtains and household laundry', TRUE, NULL),
  ('c10e0278-1c7d-4b8f-830d-447766bf9b0c'::uuid, 'Wash & Fold', 'Everyday laundry charged by weight', TRUE, NULL),
  ('cd06e4af-5f11-429d-881e-dcb08d2993c3'::uuid, 'TESTING CATEGORY 1', NULL, FALSE, NULL),
  ('e2ed5aa1-06c1-4e12-9afa-7ef45aeb7167'::uuid, 'Wash & Steam Iron', 'Washing with professional steam ironing', TRUE, NULL),
  ('f20c722d-5a08-4f96-97df-982688fde679'::uuid, 'new testing category edited', 'Testing edited', FALSE, NULL),
  ('fccb8670-7233-4bc7-9cda-95d2f3220f3b'::uuid, 'e', 'ee', FALSE, NULL)
ON CONFLICT (id) DO NOTHING;

-- packages: 0 rows on source (no INSERT statements required)

-- ----------------------------------------------------------------------------
-- STAGE 1B: FIRST-LEVEL DEPENDENT TABLES
-- ----------------------------------------------------------------------------

-- role_permissions: 0 rows on source (no INSERT statements required)

-- services (137 rows)
INSERT INTO public.services (id, category_id, name, description, pricing_unit, is_active, created_at, deleted_at) VALUES
  ('003306e9-4ca9-40ce-ad15-6b57308fe694'::uuid, 'cd06e4af-5f11-429d-881e-dcb08d2993c3'::uuid, 'TESTING SERVICE 1', NULL, 'piece', FALSE, '2026-10-15T08:25:42.633015+00:00'::timestamptz, NULL),
  ('01551830-681c-4047-97c3-72b99784f040'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Trouser', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('018a2633-a7f9-4b07-888e-e319526aa5d7'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Trouser', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('0203dfcd-ca63-436e-89a6-a20faeb26ac0'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Silk Saree', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('03cca27e-91b8-4919-ae24-1afb58dd390b'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Basic Lehenga', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('05c9dfed-4ee5-46a1-8517-ad8777c6bf01'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Double Bedsheet - Wash', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('09835c5a-9c0d-481e-84e0-93e513644311'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Heavy Work Gown', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('0bae201d-2818-4392-84ac-0cd833997f31'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Single Bedsheet - Wash & Iron', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('0d0e2aad-d7ef-4fd9-a377-82ff69bb8722'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Short Dress', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('0db8833b-0880-4f4d-b155-f72a2df4aa19'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Leather Shoes', NULL, 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('155d2f15-0c08-4a03-9534-dce18bf8ff7d'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Pyjama', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('1cc355c0-b433-445f-b29d-d2abac000a24'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Sanitization', NULL, 'kg', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('1db9e38e-7131-4af9-bc61-4d1d19ee62be'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Pillow Cleaning', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('20e60b10-c71d-424e-a909-8480763e7c0b'::uuid, 'fccb8670-7233-4bc7-9cda-95d2f3220f3b'::uuid, 'TSING RAZOR', NULL, 'piece', FALSE, '2026-10-15T08:24:44.389082+00:00'::timestamptz, NULL),
  ('24cd4315-5aa3-40cc-a08a-e4c56e8ea1c6'::uuid, 'f20c722d-5a08-4f96-97df-982688fde679'::uuid, 'Testing new service', 'testing', 'piece', FALSE, '2026-10-01T06:45:30.874141+00:00'::timestamptz, NULL),
  ('2542dffd-604e-4430-8fa4-bb8af413c07a'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - 3-Piece Suit', NULL, 'set', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('28c105e5-e266-4cbd-a110-fe65dae2f423'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Chinos', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('2929ec94-0c21-464c-a31e-454ae37ae290'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Kurta + Pyjama', NULL, 'set', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('29970820-04c3-4e64-9d86-42afec27a0a8'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Women - Heavy Saree', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('29bcb556-b593-4353-b462-4c898843de96'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('2b2d98e7-7692-4981-87dd-f0fbf0490a71'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Single Quilt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('2d48d118-7b40-4e7a-bb8f-cf96c12f77e7'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Skirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('2eb579bd-0de3-437c-9f91-8e5db66c1dd5'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - T-Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('2eba515b-a608-413f-8a78-f6da7addf2ec'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Fabric Softener', NULL, 'kg', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('2ec0ce3b-fd2a-4a18-b11e-b60ea24177bc'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Jeans', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('2fb0bd35-dc36-4874-b523-61d2ea996dc7'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Pillow Cover - Wash & Iron', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('2fc64d46-bee5-473b-9530-db529cb18698'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Hoodie', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('32cfe929-52ef-4958-8f60-5d35bb0d11aa'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Premium - Blazer', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('330327aa-4854-430a-99df-894d015b6389'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Shorts', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('33a09438-4a03-4bc5-a34c-4437725000a2'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Kurti', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('33a3b663-cc8c-4320-b780-f6258f65b544'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Deodorization', 'Add-on', 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('39055ce2-d129-4e9c-9147-144ab3c3d6fd'::uuid, '2587c97e-5fbd-465b-82a0-78f30bb02e27'::uuid, 'Premium Laundry', 'Premium garment care', 'kg', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('3aeafed5-eedc-40b9-a7b4-7cb550794ad5'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Premium - Suit', NULL, 'set', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('3c8ffbc9-08ac-4de2-8bfb-ed26123c3163'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Pyjama', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('3d30539b-cdeb-4dc2-ae6b-c513d0f87e00'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Skirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('41d412a6-4656-4e08-a02c-8b64e8b55551'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Starching', NULL, 'item', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('4272b62b-9e77-4c78-a13b-a7ee58d3415a'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Palazzo', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('444b9ff5-6fb0-4872-b386-bbb96f3aa2ee'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Long Kurti', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('4538ed1c-e72d-4bf6-8462-350026e7a0d5'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Testing service', NULL, 'piece', FALSE, '2026-10-01T06:28:13.988013+00:00'::timestamptz, NULL),
  ('4559a7b3-53af-4f06-8152-8f59501211f9'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Basic Shoe Cleaning', NULL, 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('46d87c27-e75a-4476-a7fb-3862ad3ae815'::uuid, 'fccb8670-7233-4bc7-9cda-95d2f3220f3b'::uuid, 'testing service', 'description', 'piece', FALSE, '2026-09-30T09:34:32.825498+00:00'::timestamptz, NULL),
  ('4801afbe-9509-4e06-8681-6a777709c0de'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Heavy Work Blouse', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('48f4a5c3-17fc-4435-b000-221eaa4ea1c2'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Jacket', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('4a6128af-078b-4abd-ba96-4f0ce4909cea'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Sneakers', NULL, 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('51e06636-5c0f-441c-99b8-ec9e8a4e245b'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Dupatta', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('52847f2a-ea33-45fa-bfbe-1f73557cf282'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Large Curtain', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('53bfdb89-482e-4898-bcc2-75fced7ada85'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Kurti', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('55ae7ffe-9e81-457a-8afe-e587a220da6e'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Small Carpet', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('55bd316a-89ba-46ef-8dc6-8c892f655469'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Men - T-Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('575504b7-9431-4959-898d-3b1cdb7e9523'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Track Pant', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('59453b0b-0b16-4897-ad5a-bc81958bb101'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Salwar', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('5c11aebc-78c4-49c2-927a-0376a0bfafa0'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Towel - Wash', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('5c897e06-2689-4b39-a4f1-a5df15a2d29d'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Towel - Wash & Iron', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('5e24e0df-9cab-47f3-b634-8ed14d7411bd'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Short Dress', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('5f2fb53a-e150-4fef-b68f-0578b0abb60e'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Joggers', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('5fde8277-e6c1-40e9-a5f1-5bc2c7f89940'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Heavy Stain Removal', 'Starting price', 'item', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('61806faf-78df-4094-8403-b429406897c9'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Premium Sneakers', NULL, 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('62c7ef77-b744-4610-90db-e1ea1752ab8b'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Leather Jacket', 'Special care', 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('62fd0cbd-27d2-4140-8c6e-17a12ee7daf2'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Waistcoat', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('641bc022-577b-4734-ba47-23495cf25974'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Salwar', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('6563853e-905f-43bf-ad01-70457b0f8be8'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Blazer', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('66281e81-20ca-4705-90da-a5bbb525faf1'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Small Curtain', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('68853501-6c1b-4d08-bacd-b3db8d25c249'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Heavy Kurta', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('697b94cf-0397-429c-a3b7-f91b96aea461'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Pillow Cover - Wash', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('6bab6ceb-f92e-4a3c-b8c9-2296229abab1'::uuid, 'c10e0278-1c7d-4b8f-830d-447766bf9b0c'::uuid, 'Wash & Fold', 'Everyday garments', 'kg', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('6d664f2e-d70b-409a-a67a-b85fe328b9d6'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Gown', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('6defa4ed-da19-4b96-81fd-109a9e799197'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Sports Shoes', NULL, 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('6e692275-f594-483a-92d1-cbbb2eaa9d02'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Long Kurti', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('719a0543-6310-454f-bf4a-bec0f6b87555'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Large Carpet', 'Price after inspection', 'quote', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('73c6c78d-afa5-4984-b42d-04716a8a8ea2'::uuid, 'e2ed5aa1-06c1-4e12-9afa-7ef45aeb7167'::uuid, 'Wash & Steam Iron', 'Most popular', 'kg', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('7443d8a3-e455-47c4-8a4d-3202760abcc1'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Hanger Packing', NULL, 'item', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('755b9bfd-add8-4f4c-b9a3-15d29a2a43ea'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Sweater', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('75c5a3d9-5f27-430c-92a4-68586a908e49'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Premium / Party Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('77134901-5c39-4476-869c-f059dbc0fefa'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Palazzo', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('7761efb3-e937-4099-924e-9dfca0b218dc'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Basic Stain Removal', NULL, 'item', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('7821e8be-3b87-4654-b98a-8a60fd98b7a4'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Single Bedsheet - Wash', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('788c25f0-d68e-4c0a-b994-7b42a66604be'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Heavy Lehenga', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('78adbd85-1fd0-4342-b56f-f0fb8530cf6f'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Double Bedsheet - Wash & Iron', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('79ae07ee-83f0-43d8-83ca-64c45466aa96'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Shorts', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('7e1a14c1-f88b-4164-bb2e-48360eb5871f'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Premium Restoration', 'Starting price', 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('7ef38c5f-e1e1-4719-a645-b24a9cbb5e37'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Cotton Saree', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('843eb1fd-a28e-4b1d-a6b6-6da5280444bc'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Chinos', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('87ff0a62-596c-4f33-a88c-f9689aeeab8b'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Kurta', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('888fd5a3-a1b2-4f17-8349-3d54dd425c98'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Jeans', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('8ae8e089-5c51-4d25-8bc3-ac19b1bbd376'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Suede Shoes', NULL, 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('8bb62537-e6d9-495a-9943-cbc77955f13c'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Cotton Saree', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('9006e48a-d503-4701-b88e-8a6a9c0e7e1f'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Women - Long Dress', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('915bab37-1daa-4cf4-b0a5-46eae30ac9f3'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('95574cca-11f2-4b1c-9350-93e0c40f4976'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Anarkali', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('a1fb5d76-b795-4821-8da7-4e82a6dd7639'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Women - Dress', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('a6866a38-b489-4646-9c8a-fade6dda2f7a'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Double Blanket', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('a80db13c-2b43-4e83-b1db-04777326c044'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Heavy Sherwani', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('a9e84630-4b45-478d-85ec-363e3b375d04'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Kurta', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('ae758bad-4305-424c-8331-878b8c199411'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Men - Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('afd865dd-6e54-441d-8df9-0f8d5eb4a404'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - 2-Piece Suit', NULL, 'set', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('b09489e3-fe87-4715-98e4-361931b1eb9a'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - T-Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('b2373b5e-3b26-4d82-a520-c884454aa420'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Dupatta', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('b27b7487-08ba-4e65-83fc-6e1a1c299d22'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Polo T-Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('b2a05e15-6652-47fd-9004-008aa5b2dc52'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Sweater', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('b5195d51-edb0-4553-84ed-f4f1540bb7e4'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Long Dress', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('b8792e3a-561f-4b02-9a81-de5b7cc92c19'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Premium Packaging', NULL, 'order', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('bbddd652-15ed-435d-85b1-3869ee6df4d7'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Dhoti', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('bbfb5546-7bac-4e1b-af4a-8ab16f895f03'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Leggings', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('bc7fbb79-dbd1-4453-b9ad-24ebe96a47be'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Coat', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('bc9756c7-b050-4a66-8aae-60a2988d67d5'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Kurta + Pyjama Set', NULL, 'set', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('bdbe081d-8cac-40e9-964f-010c8c182c2f'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Silk Saree', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('bf0cc814-841b-4d51-b5d8-c0afdc4f8954'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Antibacterial Wash', NULL, 'kg', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('c40b4b05-6105-4034-aa5d-c1516611e51c'::uuid, 'fccb8670-7233-4bc7-9cda-95d2f3220f3b'::uuid, 'razor pay test', NULL, 'piece', FALSE, '2026-10-09T05:40:35.75651+00:00'::timestamptz, '2026-11-25T05:55:00.855+00:00'::timestamptz),
  ('c4bb44ea-59f6-4434-aff8-13e0a741fb6d'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Silk Dhoti', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('c6ca1026-3af1-4817-92fe-5abb7d58e940'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Lehenga + Blouse + Dupatta', 'Starting price', 'set', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('cb46e87c-2802-4052-9569-2ae149085690'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Individual Garment Packing', NULL, 'item', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('cb47b986-0d5b-4b37-ac1f-32dffbff1def'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Gown', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('ce38949a-3166-4039-b40f-7ed9604fe712'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Top', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('d06bc702-377b-41a0-8bfc-3f46ab93941e'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Duvet', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('d29255a4-6318-4c89-be26-79d46cfb4efd'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - Basic Sherwani', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('d426a184-b2a5-48b4-8fb9-7b55fa29513b'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Men - Kurta', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('d481cca0-fe69-49ee-9623-899c913d6582'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Boots', NULL, 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('d62ce586-9589-46d3-9714-e29d246564ba'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Designer Saree', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('d71c6292-d316-4e69-97a9-d70002af47e2'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Heavy Anarkali', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('d84e9491-18bb-45eb-a76f-44996847155d'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Double Quilt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('df0eb9c8-f566-4227-b7b9-2a9d57630f41'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Men - Jeans', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('df2b17c1-00de-416b-8ed2-678c216b25db'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Men - Pyjama', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('df8f27b1-e912-408a-9800-6303e03fb01f'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Women - Saree', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('e0ed9702-b708-49bc-b7c2-327733ddfcc4'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Basic Blouse', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('e723dc47-e496-4ea9-8f6e-b7a6faf0af72'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Women - Blouse', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('e7631f30-a9cc-4d74-be0e-697f0f5d787d'::uuid, 'ab157205-546c-42bd-b561-5c0b42a8db06'::uuid, 'Single Blanket', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('e78754d5-949d-4df6-85ce-bb7f06c93f4a'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Men - T-Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('e7ad197e-045f-4559-9baa-96c7579fa390'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Blouse', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('e931086c-e9c4-487c-a790-b3a227f73b5b'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Men - Trouser', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('ead012da-fd7a-49dc-8855-b604f4da2c97'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Long Dress', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('eb986d55-90a2-41b6-be11-d3e086563f16'::uuid, '91bea809-f162-4176-adcb-fbc011d48a26'::uuid, 'Women - Heavy Work Saree', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('ef656be7-e3de-4511-bc38-75b403070ba0'::uuid, 'a14c3e3b-b762-4ada-a3e4-7ddc80ea96d6'::uuid, 'Shoe Whitening', NULL, 'pair', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('efac6ef4-df8b-4604-a4ef-325a16a89260'::uuid, '8befe068-581c-450c-b855-c722fad7670d'::uuid, 'Household - Bedsheet', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('f07ca636-8697-447e-a24a-3d3743a6e92e'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Shirt', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('f63042bd-e924-4b3b-b4a4-22e4e7f84852'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Women - Top', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('f64ef527-32b6-42bc-a133-a3381e8cbfeb'::uuid, '5a00d418-bc35-477a-a768-eee27fb09a63'::uuid, 'Whitening Treatment', NULL, 'item', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL),
  ('f6c89999-945e-4256-ba90-dff76ef57e4a'::uuid, '2d567f55-f5c1-4724-b055-e3c6a30d76f0'::uuid, 'Men - Hoodie', NULL, 'piece', TRUE, '2026-09-26T08:43:08.304541+00:00'::timestamptz, NULL)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- STAGE 1C: SECOND-LEVEL DEPENDENT TABLES
-- ----------------------------------------------------------------------------

-- service_prices (266 rows)
INSERT INTO public.service_prices (id, service_id, facility_id, price, effective_from, effective_to) VALUES
  ('000c1d8f-3acc-43b1-98e0-953f9ce6e76b'::uuid, '8ae8e089-5c51-4d25-8bc3-ac19b1bbd376'::uuid, NULL, 499, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('00178674-56ae-49c0-a0ee-f7c776ebd1a4'::uuid, '62c7ef77-b744-4610-90db-e1ea1752ab8b'::uuid, NULL, 799, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('00a694c2-8030-47b4-8b55-8ab5f395c275'::uuid, '66281e81-20ca-4705-90da-a5bbb525faf1'::uuid, NULL, 50, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('01128fd9-38d1-4200-88b9-539c34ed53e9'::uuid, '32cfe929-52ef-4958-8f60-5d35bb0d11aa'::uuid, NULL, 60, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('026b97ba-f741-4723-8117-37f2882029ba'::uuid, '4801afbe-9509-4e06-8681-6a777709c0de'::uuid, NULL, 199, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('0514a4d6-17e0-4740-afe2-94ef7926126d'::uuid, '28c105e5-e266-4cbd-a110-fe65dae2f423'::uuid, NULL, 40, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('0565658c-951e-4d1c-b3b9-3a4cc8dfc656'::uuid, '7761efb3-e937-4099-924e-9dfca0b218dc'::uuid, NULL, 30, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('05d19efe-b643-4d92-9c47-7804a9b11077'::uuid, 'f64ef527-32b6-42bc-a133-a3381e8cbfeb'::uuid, NULL, 20, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('0704c700-6b81-4060-a686-fb5330a88b03'::uuid, 'f07ca636-8697-447e-a24a-3d3743a6e92e'::uuid, NULL, 35, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('0716125d-0dde-4808-98d1-1f0ab66bb73e'::uuid, 'd29255a4-6318-4c89-be26-79d46cfb4efd'::uuid, NULL, 499, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('09b470fa-9d08-4905-be2e-942ec2b86182'::uuid, '3aeafed5-eedc-40b9-a7b4-7cb550794ad5'::uuid, NULL, 100, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('0a0c93ce-6e7e-4d9a-860e-47c31d1e90b3'::uuid, '3aeafed5-eedc-40b9-a7b4-7cb550794ad5'::uuid, NULL, 100, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('0a96798a-291d-48dd-a961-c7294b80c0c1'::uuid, '697b94cf-0397-429c-a3b7-f91b96aea461'::uuid, NULL, 15, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('0c697cdc-2924-40b7-9cdb-6e0058a0fcfd'::uuid, '6d664f2e-d70b-409a-a67a-b85fe328b9d6'::uuid, NULL, 399, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('0c732bce-7d68-45d3-952f-e27fe9d54a2a'::uuid, '55ae7ffe-9e81-457a-8afe-e587a220da6e'::uuid, NULL, 500, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('0d919969-7393-4ad7-bbb6-d1c9293c2a9c'::uuid, 'bdbe081d-8cac-40e9-964f-010c8c182c2f'::uuid, NULL, 150, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('0da653e7-82ee-4d14-92e1-33fb64d3a6a9'::uuid, 'e723dc47-e496-4ea9-8f6e-b7a6faf0af72'::uuid, NULL, 20, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('0e6c41d9-7e1e-4f5b-9ed1-f8ab9c8b17fd'::uuid, 'b2373b5e-3b26-4d82-a520-c884454aa420'::uuid, NULL, 99, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('0ecdb342-fd1c-436d-bd3d-a8bf17290812'::uuid, '75c5a3d9-5f27-430c-92a4-68586a908e49'::uuid, NULL, 129, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('11b378bc-641e-4735-a0f5-1bcf8ed3a867'::uuid, '444b9ff5-6fb0-4872-b386-bbb96f3aa2ee'::uuid, NULL, 60, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('11ca2a3f-8701-4d52-adab-e5896472a4b2'::uuid, '87ff0a62-596c-4f33-a88c-f9689aeeab8b'::uuid, NULL, 130, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('13d2fc30-3e38-45bc-843f-03c4b9bb02d2'::uuid, 'eb986d55-90a2-41b6-be11-d3e086563f16'::uuid, NULL, 599, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('14df7e31-9b73-4aec-ba9a-58d2ef9de2f7'::uuid, '03cca27e-91b8-4919-ae24-1afb58dd390b'::uuid, NULL, 499, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('1605f5eb-27da-4248-8301-739187fe5d85'::uuid, 'efac6ef4-df8b-4604-a4ef-325a16a89260'::uuid, NULL, 40, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('177051e7-be43-4118-9324-fccffde20fa6'::uuid, 'e931086c-e9c4-487c-a790-b3a227f73b5b'::uuid, NULL, 20, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('17ac204e-e201-4f66-8332-323794628cb4'::uuid, '0203dfcd-ca63-436e-89a6-a20faeb26ac0'::uuid, NULL, 299, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('19c8cef7-d7ea-489a-9669-f3e6d5799847'::uuid, '39055ce2-d129-4e9c-9147-144ab3c3d6fd'::uuid, NULL, 149, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('1a274fa9-32cc-4e51-8977-165261ccd1ea'::uuid, '29bcb556-b593-4353-b462-4c898843de96'::uuid, NULL, 35, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('1a7366af-e855-4ff6-bdb6-aa1b80cf933a'::uuid, 'f6c89999-945e-4256-ba90-dff76ef57e4a'::uuid, NULL, 70, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('1a96eb38-9a84-4a94-9717-3065eab131be'::uuid, '68853501-6c1b-4d08-bacd-b3db8d25c249'::uuid, NULL, 180, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('1bc56a8c-5642-4396-9efa-9e11afbc5082'::uuid, '3c8ffbc9-08ac-4de2-8bfb-ed26123c3163'::uuid, NULL, 30, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('1dc918a6-be2e-4d11-bfe3-ce12502c3e63'::uuid, '788c25f0-d68e-4c0a-b994-7b42a66604be'::uuid, NULL, 999, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('1e6c86be-4086-4008-a2c3-c5f7aa70ffa9'::uuid, '2ec0ce3b-fd2a-4a18-b11e-b60ea24177bc'::uuid, NULL, 45, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('1ff46418-879b-483e-9b37-e5a85d32b707'::uuid, '1cc355c0-b433-445f-b29d-d2abac000a24'::uuid, NULL, 15, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('226539cb-6b6f-44d3-84c5-b0cdd7b983fd'::uuid, '3d30539b-cdeb-4dc2-ae6b-c513d0f87e00'::uuid, NULL, 149, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('2486ffa4-84bc-40ea-b063-d7db7cd8eb85'::uuid, '2b2d98e7-7692-4981-87dd-f0fbf0490a71'::uuid, NULL, 350, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('249df8d3-881c-4c82-9af9-99ed7b56cb6a'::uuid, '95574cca-11f2-4b1c-9350-93e0c40f4976'::uuid, NULL, 349, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('2527c28f-6f8c-419d-9742-4835e83c4fd3'::uuid, '4a6128af-078b-4abd-ba96-4f0ce4909cea'::uuid, NULL, 299, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('2566da7b-d7ea-4aac-af27-a34793b29f76'::uuid, '1db9e38e-7131-4af9-bc61-4d1d19ee62be'::uuid, NULL, 100, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('292702e4-769d-4ffc-a69e-7ad28fe9cece'::uuid, 'd62ce586-9589-46d3-9714-e29d246564ba'::uuid, NULL, 399, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('2998adb7-aed8-4f3d-a3fd-c751c50448c2'::uuid, '68853501-6c1b-4d08-bacd-b3db8d25c249'::uuid, NULL, 180, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('2b8a741a-ccc9-4c86-aa9b-079a0a8423fd'::uuid, '5c11aebc-78c4-49c2-927a-0376a0bfafa0'::uuid, NULL, 25, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('2bafe32d-4f77-46eb-b4cb-81abfef2cf7f'::uuid, 'a6866a38-b489-4646-9c8a-fade6dda2f7a'::uuid, NULL, 350, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('2bbc9aec-67b7-4b70-9e54-eca3e2e5c6c7'::uuid, '9006e48a-d503-4701-b88e-8a6a9c0e7e1f'::uuid, NULL, 60, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('2c7061c9-9927-40d3-a6f7-ebeac76d7431'::uuid, 'b27b7487-08ba-4e65-83fc-6e1a1c299d22'::uuid, NULL, 35, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('2ded8c8a-3702-4f66-90c7-133cc1130ad5'::uuid, '33a09438-4a03-4bc5-a34c-4437725000a2'::uuid, NULL, 129, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('2e44e775-8434-45aa-8f74-43600de5087e'::uuid, '6e692275-f594-483a-92d1-cbbb2eaa9d02'::uuid, NULL, 159, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('2f1cf28d-3c75-4184-8020-e460f84b03bf'::uuid, 'd62ce586-9589-46d3-9714-e29d246564ba'::uuid, NULL, 399, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('2f85ae89-4881-42a6-8267-335b71ec9cc0'::uuid, 'bbddd652-15ed-435d-85b1-3869ee6df4d7'::uuid, NULL, 50, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('30350593-718a-4441-be00-940a23b4d4bc'::uuid, '575504b7-9431-4959-898d-3b1cdb7e9523'::uuid, NULL, 35, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('32127009-028d-41fa-8f6e-b82f505c1569'::uuid, '52847f2a-ea33-45fa-bfbe-1f73557cf282'::uuid, NULL, 80, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('328b6136-2b5f-4f2a-945b-0a4ca9a99bc7'::uuid, '73c6c78d-afa5-4984-b42d-04716a8a8ea2'::uuid, NULL, 119, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('3305b643-9b36-4f09-a642-bd4b89039ba8'::uuid, '6bab6ceb-f92e-4a3c-b8c9-2296229abab1'::uuid, NULL, 89, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('332ac9c7-207c-4153-9eb9-a664a4e87696'::uuid, 'c6ca1026-3af1-4817-92fe-5abb7d58e940'::uuid, NULL, 1199, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('343033d8-ed15-4110-b514-22d7e2ce35a4'::uuid, '78adbd85-1fd0-4342-b56f-f0fb8530cf6f'::uuid, NULL, 100, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('343cccd8-9ab4-4c54-8fa3-4516823c7235'::uuid, '2fb0bd35-dc36-4874-b523-61d2ea996dc7'::uuid, NULL, 25, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('357325a8-1d47-48d0-85af-3a788f3b69f6'::uuid, 'bbfb5546-7bac-4e1b-af4a-8ab16f895f03'::uuid, NULL, 30, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('35f273d1-47b3-425a-91e0-a76cfdbe21b8'::uuid, '33a09438-4a03-4bc5-a34c-4437725000a2'::uuid, NULL, 129, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('37e01831-0caa-4ba4-975a-17ef75b39f69'::uuid, 'f07ca636-8697-447e-a24a-3d3743a6e92e'::uuid, NULL, 35, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('382a3c00-2f74-4b42-b892-a0b9bffb5618'::uuid, '48f4a5c3-17fc-4435-b000-221eaa4ea1c2'::uuid, NULL, 249, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('395a9a4f-9bc5-40d3-b97b-6777af7b790c'::uuid, 'bc9756c7-b050-4a66-8aae-60a2988d67d5'::uuid, NULL, 75, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('397dab04-df7a-48e1-87f7-cb1c169d5e4d'::uuid, '5fde8277-e6c1-40e9-a5f1-5bc2c7f89940'::uuid, NULL, 75, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('39b21b59-4d39-47e0-b0c2-be23771d2250'::uuid, '4559a7b3-53af-4f06-8152-8f59501211f9'::uuid, NULL, 199, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('3b85f189-4414-4055-a18c-ba8d51261590'::uuid, '6d664f2e-d70b-409a-a67a-b85fe328b9d6'::uuid, NULL, 399, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('3cf53c12-ce8c-40bc-bf99-1db0ac7c6772'::uuid, '53bfdb89-482e-4898-bcc2-75fced7ada85'::uuid, NULL, 50, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('3e2b8959-6650-445d-891a-63d93b08f130'::uuid, 'a80db13c-2b43-4e83-b1db-04777326c044'::uuid, NULL, 799, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('3e2bb5fa-cac4-41bd-8d37-697d756ce702'::uuid, '2ec0ce3b-fd2a-4a18-b11e-b60ea24177bc'::uuid, NULL, 45, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('3e53b11d-ef79-496e-b52f-0d363750e6b9'::uuid, 'b09489e3-fe87-4715-98e4-361931b1eb9a'::uuid, NULL, 30, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('3f56bb03-6415-4d47-ae5d-8f7fc98e6da0'::uuid, 'b27b7487-08ba-4e65-83fc-6e1a1c299d22'::uuid, NULL, 35, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('401689d6-e7da-48ae-b585-912ddbae1fcb'::uuid, '2eb579bd-0de3-437c-9f91-8e5db66c1dd5'::uuid, NULL, 30, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('40825a8a-5fac-41b3-9f0e-16f6adfd6f8a'::uuid, '155d2f15-0c08-4a03-9534-dce18bf8ff7d'::uuid, NULL, 80, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('41faed18-e282-4cce-8053-61fd7181b311'::uuid, '0203dfcd-ca63-436e-89a6-a20faeb26ac0'::uuid, NULL, 299, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('438b2820-201b-4e39-8329-09589831850a'::uuid, '75c5a3d9-5f27-430c-92a4-68586a908e49'::uuid, NULL, 129, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('4438ceac-776e-44e9-9dc0-89e632f0f766'::uuid, '697b94cf-0397-429c-a3b7-f91b96aea461'::uuid, NULL, 15, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('452ec069-6e12-43cc-836a-83f1631ff790'::uuid, 'df8f27b1-e912-408a-9800-6303e03fb01f'::uuid, NULL, 50, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('456337c3-7b4c-4775-b161-a3d846dca3dc'::uuid, '09835c5a-9c0d-481e-84e0-93e513644311'::uuid, NULL, 699, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('458af1b1-16c4-45ff-a619-c09a3dea387a'::uuid, 'e7631f30-a9cc-4d74-be0e-697f0f5d787d'::uuid, NULL, 250, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('45c06bf9-4160-44dc-9837-2dd993bfd4c1'::uuid, 'e931086c-e9c4-487c-a790-b3a227f73b5b'::uuid, NULL, 20, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('4708526f-cd7f-4239-b00c-8fc8ac3132ce'::uuid, 'cb46e87c-2802-4052-9569-2ae149085690'::uuid, NULL, 10, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('47108342-c56a-4c19-a8c1-2198db1f1151'::uuid, 'b2373b5e-3b26-4d82-a520-c884454aa420'::uuid, NULL, 99, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('47816b5f-7f84-41cc-bb9b-af28ae819a31'::uuid, 'b5195d51-edb0-4553-84ed-f4f1540bb7e4'::uuid, NULL, 120, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('48079d69-0b0b-4fc1-8c54-b14b5f7773a3'::uuid, '888fd5a3-a1b2-4f17-8349-3d54dd425c98'::uuid, NULL, 120, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('482a650b-9984-4d0c-889e-3736dd728488'::uuid, '62fd0cbd-27d2-4140-8c6e-17a12ee7daf2'::uuid, NULL, 150, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('49754da8-2a50-4f47-a89d-cefd23e669dd'::uuid, '5c897e06-2689-4b39-a4f1-a5df15a2d29d'::uuid, NULL, 40, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('4a01c968-345f-464a-9616-7f99d193708f'::uuid, 'ce38949a-3166-4039-b40f-7ed9604fe712'::uuid, NULL, 99, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('4a752258-210b-4351-a3b2-13406d02a3ca'::uuid, '2eb579bd-0de3-437c-9f91-8e5db66c1dd5'::uuid, NULL, 30, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('4b525656-ff7b-4db2-b8bf-863c4fe4886f'::uuid, 'd29255a4-6318-4c89-be26-79d46cfb4efd'::uuid, NULL, 499, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('4d85309e-7821-4b0c-9500-90c1590daeda'::uuid, '1cc355c0-b433-445f-b29d-d2abac000a24'::uuid, NULL, 15, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('4dc78b40-08a3-4a13-bae7-0279e334606f'::uuid, 'bf0cc814-841b-4d51-b5d8-c0afdc4f8954'::uuid, NULL, 15, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('4ef01386-07c5-48ff-819d-b9ad0a4c1e01'::uuid, '4272b62b-9e77-4c78-a13b-a7ee58d3415a'::uuid, NULL, 40, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('4efa56eb-89b9-4c83-9e90-f6eab3e10e86'::uuid, 'ef656be7-e3de-4511-bc38-75b403070ba0'::uuid, NULL, 249, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('50ee647d-40e8-4563-913c-f9192362fcd5'::uuid, 'd06bc702-377b-41a0-8bfc-3f46ab93941e'::uuid, NULL, 400, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('51ef770c-38bb-46dc-895b-3df78c1c6dfb'::uuid, '2fb0bd35-dc36-4874-b523-61d2ea996dc7'::uuid, NULL, 25, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('52a11535-ca77-42cb-9377-1c2843449d92'::uuid, '46d87c27-e75a-4476-a7fb-3862ad3ae815'::uuid, NULL, 200, '2026-09-30T09:34:32.905+00:00'::timestamptz, NULL),
  ('52b06061-6afd-471a-bb82-3aa84f71f0ed'::uuid, '39055ce2-d129-4e9c-9147-144ab3c3d6fd'::uuid, NULL, 149, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('534faaa3-4cbf-48e8-9d4a-4ff7bc7da102'::uuid, '2eba515b-a608-413f-8a78-f6da7addf2ec'::uuid, NULL, 10, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('53dfd520-70fb-4dad-9945-9d9ffa8bf04a'::uuid, 'e7ad197e-045f-4559-9baa-96c7579fa390'::uuid, NULL, 40, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('552a0124-7571-4837-874a-cc491e205df7'::uuid, '55bd316a-89ba-46ef-8dc6-8c892f655469'::uuid, NULL, 15, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('554f2ac0-57db-4441-bacf-f63008aba85e'::uuid, '61806faf-78df-4094-8403-b429406897c9'::uuid, NULL, 399, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('556355a0-8cac-4860-9204-73c3c3683a74'::uuid, '3d30539b-cdeb-4dc2-ae6b-c513d0f87e00'::uuid, NULL, 149, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('5596db18-af75-4c27-863b-28f8e06fb960'::uuid, '4272b62b-9e77-4c78-a13b-a7ee58d3415a'::uuid, NULL, 40, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('577d28ad-a24c-4651-aead-9857147d023f'::uuid, '6e692275-f594-483a-92d1-cbbb2eaa9d02'::uuid, NULL, 159, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('57b7fd28-b753-4914-8632-fb0f02d793a2'::uuid, '03cca27e-91b8-4919-ae24-1afb58dd390b'::uuid, NULL, 499, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('58753ad8-b349-4c9f-81f0-4f52b18b8fc5'::uuid, 'a1fb5d76-b795-4821-8da7-4e82a6dd7639'::uuid, NULL, 40, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('59e05829-2d2e-4626-8d49-658cdb092ab4'::uuid, 'e723dc47-e496-4ea9-8f6e-b7a6faf0af72'::uuid, NULL, 20, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('5b0f4ec8-3e2b-4276-837a-c60083e4c00b'::uuid, '0d0e2aad-d7ef-4fd9-a377-82ff69bb8722'::uuid, NULL, 199, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('5c5e28cf-163e-45c3-945a-6321505a3707'::uuid, '2542dffd-604e-4430-8fa4-bb8af413c07a'::uuid, NULL, 549, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('6073a494-e5e0-4312-8e65-15ef69fa779e'::uuid, 'd481cca0-fe69-49ee-9623-899c913d6582'::uuid, NULL, 599, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('6162de89-6943-4902-9bca-e0a59c1e5b9b'::uuid, '7443d8a3-e455-47c4-8a4d-3202760abcc1'::uuid, NULL, 15, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('660d996f-7b49-469d-bad0-b3133475bcaa'::uuid, '3c8ffbc9-08ac-4de2-8bfb-ed26123c3163'::uuid, NULL, 30, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('665a2c2d-0dfe-409a-978e-bbe48c18e811'::uuid, '5f2fb53a-e150-4fef-b68f-0578b0abb60e'::uuid, NULL, 35, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('66d576c8-fa4b-4016-9759-288d3b07ecbd'::uuid, 'cb47b986-0d5b-4b37-ac1f-32dffbff1def'::uuid, NULL, 180, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('66e672d8-cb0d-4ea2-a580-57e1d30a71a6'::uuid, '0db8833b-0880-4f4d-b155-f72a2df4aa19'::uuid, NULL, 399, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('68066f6e-aaea-45c5-8560-ff892a7d71aa'::uuid, '7443d8a3-e455-47c4-8a4d-3202760abcc1'::uuid, NULL, 15, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('68dce756-7447-4510-9bdc-e9af35c91829'::uuid, 'df0eb9c8-f566-4227-b7b9-2a9d57630f41'::uuid, NULL, 20, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('6a789669-6ae6-4ca3-a2b4-0f63f1e19b12'::uuid, '33a3b663-cc8c-4320-b780-f6258f65b544'::uuid, NULL, 99, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('6bd7b1e1-61e1-4ac5-a705-48786b96d735'::uuid, 'bbddd652-15ed-435d-85b1-3869ee6df4d7'::uuid, NULL, 50, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('6e4f1125-4bcb-49ee-9a41-e48f7bf832d6'::uuid, '2929ec94-0c21-464c-a31e-454ae37ae290'::uuid, NULL, 190, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('6f64ea52-45f1-43fd-a492-871348bdbd17'::uuid, '444b9ff5-6fb0-4872-b386-bbb96f3aa2ee'::uuid, NULL, 60, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('704c4c52-263d-47a8-b384-bdcc2c1d7ee6'::uuid, 'a80db13c-2b43-4e83-b1db-04777326c044'::uuid, NULL, 799, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('7106c6c0-c462-43cf-b8e6-85c8bc71fdcf'::uuid, 'afd865dd-6e54-441d-8df9-0f8d5eb4a404'::uuid, NULL, 449, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('7210975a-e9db-48a5-94b9-b88889f7c859'::uuid, 'cb46e87c-2802-4052-9569-2ae149085690'::uuid, NULL, 10, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('73616dee-6d79-4c58-bf14-c7dab6e806f0'::uuid, '7761efb3-e937-4099-924e-9dfca0b218dc'::uuid, NULL, 30, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('736f9aaa-ee6f-44a8-b901-71c49891592b'::uuid, 'eb986d55-90a2-41b6-be11-d3e086563f16'::uuid, NULL, 599, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('74d3868e-befe-41a5-9d0a-116018e58061'::uuid, '59453b0b-0b16-4897-ad5a-bc81958bb101'::uuid, NULL, 40, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('74f99670-7343-42f0-b784-d9b616383072'::uuid, '7821e8be-3b87-4654-b98a-8a60fd98b7a4'::uuid, NULL, 40, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('75468452-a40a-4a1b-b799-291302ea924c'::uuid, '6563853e-905f-43bf-ad01-70457b0f8be8'::uuid, NULL, 249, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('75cfe23f-52f0-475c-8dad-f815a6b29705'::uuid, 'e0ed9702-b708-49bc-b7c2-327733ddfcc4'::uuid, NULL, 99, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('75e785d1-df59-4559-b740-557c2cefeb7b'::uuid, 'b8792e3a-561f-4b02-9a81-de5b7cc92c19'::uuid, NULL, 20, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('76717983-67ff-44c5-9977-13f8ffc5fc3b'::uuid, 'f63042bd-e924-4b3b-b4a4-22e4e7f84852'::uuid, NULL, 35, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('770b123e-da0f-4409-b25a-ea458499a23b'::uuid, '48f4a5c3-17fc-4435-b000-221eaa4ea1c2'::uuid, NULL, 249, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('778e68e7-901f-4b6c-889c-ec2b3b139a79'::uuid, '28c105e5-e266-4cbd-a110-fe65dae2f423'::uuid, NULL, 40, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('7975e8d9-4bfd-4ac9-83b8-f0595f41dc20'::uuid, 'e78754d5-949d-4df6-85ce-bb7f06c93f4a'::uuid, NULL, 89, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('79fc0d24-e825-4ade-b80a-79113e7c8e21'::uuid, 'd71c6292-d316-4e69-97a9-d70002af47e2'::uuid, NULL, 599, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('7ad09a18-672f-45a0-a6ae-1d633253130a'::uuid, 'd84e9491-18bb-45eb-a76f-44996847155d'::uuid, NULL, 450, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('7b6052e1-ce07-444c-a3b2-362ccba97223'::uuid, '6bab6ceb-f92e-4a3c-b8c9-2296229abab1'::uuid, NULL, 89, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('7c4e598a-8acb-4b56-ac45-a12af05813a6'::uuid, 'ef656be7-e3de-4511-bc38-75b403070ba0'::uuid, NULL, 249, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('7d87e1fa-f5e7-4695-8db5-feaed1825bef'::uuid, 'b2a05e15-6652-47fd-9004-008aa5b2dc52'::uuid, NULL, 80, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('7ec0cae9-2599-47c9-bf81-25e94ba5081f'::uuid, 'efac6ef4-df8b-4604-a4ef-325a16a89260'::uuid, NULL, 40, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('7f21254f-169d-4cff-864a-0e610e1e01e7'::uuid, '8bb62537-e6d9-495a-9943-cbc77955f13c'::uuid, NULL, 199, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('7f475bf3-affb-4332-ba78-a8b928f2bb18'::uuid, '05c9dfed-4ee5-46a1-8517-ad8777c6bf01'::uuid, NULL, 60, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('81961d64-0c70-49f2-bd27-35df0a226012'::uuid, 'b09489e3-fe87-4715-98e4-361931b1eb9a'::uuid, NULL, 30, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('81ae93d9-b385-473b-9417-3031899144fb'::uuid, '2d48d118-7b40-4e7a-bb8f-cf96c12f77e7'::uuid, NULL, 50, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('81b881b0-2694-4693-8ee0-9ce0e6b5384a'::uuid, '51e06636-5c0f-441c-99b8-ec9e8a4e245b'::uuid, NULL, 30, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('82e15d43-42b5-422d-9a50-bbf81e642642'::uuid, '641bc022-577b-4734-ba47-23495cf25974'::uuid, NULL, 110, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('83a99779-5bb5-478a-94c3-1dd335c02103'::uuid, 'a9e84630-4b45-478d-85ec-363e3b375d04'::uuid, NULL, 50, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('83dd241f-6884-4a6c-9e29-ea577d3e0e53'::uuid, 'f6c89999-945e-4256-ba90-dff76ef57e4a'::uuid, NULL, 70, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('86a370a5-1a21-4887-9330-6bf6640a67d6'::uuid, '1db9e38e-7131-4af9-bc61-4d1d19ee62be'::uuid, NULL, 100, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('880727d9-0d9d-4452-9590-32df7835360c'::uuid, 'bc9756c7-b050-4a66-8aae-60a2988d67d5'::uuid, NULL, 75, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('8874e9d1-29bf-462a-876c-114ffc5b3588'::uuid, '5f2fb53a-e150-4fef-b68f-0578b0abb60e'::uuid, NULL, 35, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('88f3754d-918a-41e1-82d3-8d4c57fad93e'::uuid, '6563853e-905f-43bf-ad01-70457b0f8be8'::uuid, NULL, 249, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('892352bb-7f69-4503-8bcc-5ddf59cff867'::uuid, '61806faf-78df-4094-8403-b429406897c9'::uuid, NULL, 399, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('8927aad2-e4f8-4b0b-ac5a-1a8de840f975'::uuid, '2fc64d46-bee5-473b-9530-db529cb18698'::uuid, NULL, 149, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('8a99c399-897b-41e3-a491-b5837a415f29'::uuid, '755b9bfd-add8-4f4c-b9a3-15d29a2a43ea'::uuid, NULL, 149, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('8bb957d0-c79f-4cf5-9b31-37cc4b628cfb'::uuid, 'e7ad197e-045f-4559-9baa-96c7579fa390'::uuid, NULL, 40, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('8c35c444-b43e-47a9-b275-74ac835bfb09'::uuid, '7ef38c5f-e1e1-4719-a645-b24a9cbb5e37'::uuid, NULL, 100, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('8c541e6e-fa66-41f6-a582-4f61f0b5fa0b'::uuid, '95574cca-11f2-4b1c-9350-93e0c40f4976'::uuid, NULL, 349, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('8e836e0d-6489-4f48-84e7-0b308b511472'::uuid, 'bf0cc814-841b-4d51-b5d8-c0afdc4f8954'::uuid, NULL, 15, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('8f8cd4f7-32d6-4891-8d46-bc9e40ae3853'::uuid, '24cd4315-5aa3-40cc-a08a-e4c56e8ea1c6'::uuid, NULL, 30, '2026-10-01T06:45:31.029+00:00'::timestamptz, '2026-10-01T06:45:47.523+00:00'::timestamptz),
  ('904c10ca-4b4c-4756-a4a7-21fdb929fa7b'::uuid, '87ff0a62-596c-4f33-a88c-f9689aeeab8b'::uuid, NULL, 130, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('91a9be45-587b-4891-a2ef-3e02436121f7'::uuid, 'c6ca1026-3af1-4817-92fe-5abb7d58e940'::uuid, NULL, 1199, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('924bb375-504b-467e-a17a-aafea79562f1'::uuid, '79ae07ee-83f0-43d8-83ca-64c45466aa96'::uuid, NULL, 30, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('92960659-340a-49a0-947e-cc97ce5ccd30'::uuid, 'c4bb44ea-59f6-4434-aff8-13e0a741fb6d'::uuid, NULL, 75, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('94e889a0-da45-44e9-b872-b35fc5c959e3'::uuid, 'cb47b986-0d5b-4b37-ac1f-32dffbff1def'::uuid, NULL, 180, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('969eb9fa-9e32-428e-815c-1607c222917a'::uuid, 'ae758bad-4305-424c-8331-878b8c199411'::uuid, NULL, 15, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('9726deb6-b90e-42af-b707-ebb36b5cf1b6'::uuid, 'ae758bad-4305-424c-8331-878b8c199411'::uuid, NULL, 15, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('9a48cd30-4d52-431d-a71f-b65636b95c37'::uuid, '79ae07ee-83f0-43d8-83ca-64c45466aa96'::uuid, NULL, 30, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('9a77a077-bfcd-4439-981c-b3fd97e168fd'::uuid, 'ce38949a-3166-4039-b40f-7ed9604fe712'::uuid, NULL, 99, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('9a7c0e6f-3b6f-4ebc-b1d1-67c7c351268b'::uuid, 'df8f27b1-e912-408a-9800-6303e03fb01f'::uuid, NULL, 50, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('9b6bbb1c-28f5-4d24-9a43-597bab97271c'::uuid, 'ead012da-fd7a-49dc-8855-b604f4da2c97'::uuid, NULL, 299, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('9c5e348c-dd21-4b79-b7e7-d1634f6a1252'::uuid, '53bfdb89-482e-4898-bcc2-75fced7ada85'::uuid, NULL, 50, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('9f25c987-97bb-4671-8fa4-078479a6a23f'::uuid, 'bbfb5546-7bac-4e1b-af4a-8ab16f895f03'::uuid, NULL, 30, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('9f42b77f-cda9-4fe8-8362-3f7641a247c5'::uuid, '018a2633-a7f9-4b07-888e-e319526aa5d7'::uuid, NULL, 110, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('9fcd2b5e-a19e-4ba7-aa11-37a725eaec12'::uuid, '4559a7b3-53af-4f06-8152-8f59501211f9'::uuid, NULL, 199, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('a0719348-9a83-4179-b670-63e6414a4702'::uuid, 'bc7fbb79-dbd1-4453-b9ad-24ebe96a47be'::uuid, NULL, 299, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('a1788269-dd25-48b7-a009-e1276ec6274c'::uuid, '2929ec94-0c21-464c-a31e-454ae37ae290'::uuid, NULL, 190, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('a190929e-735c-4f03-ad3a-ec21086e55f8'::uuid, '01551830-681c-4047-97c3-72b99784f040'::uuid, NULL, 40, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('a1c6b35d-eaff-455e-8393-60b7f413a05a'::uuid, '55ae7ffe-9e81-457a-8afe-e587a220da6e'::uuid, NULL, 500, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('a24c9077-a6a0-422c-9c95-f624bd317ba0'::uuid, 'c4bb44ea-59f6-4434-aff8-13e0a741fb6d'::uuid, NULL, 75, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('a2587ef3-a648-48e8-813f-b49e747fc794'::uuid, '0db8833b-0880-4f4d-b155-f72a2df4aa19'::uuid, NULL, 399, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('a47808b4-73b5-490f-9e41-94f1afe29ca6'::uuid, '843eb1fd-a28e-4b1d-a6b6-6da5280444bc'::uuid, NULL, 110, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('a727980f-2d4e-4b57-aa28-cb769cab16c8'::uuid, 'df0eb9c8-f566-4227-b7b9-2a9d57630f41'::uuid, NULL, 20, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('a77e9f25-9ea1-42fd-8655-a4af6cd3fb8d'::uuid, '24cd4315-5aa3-40cc-a08a-e4c56e8ea1c6'::uuid, NULL, 50, '2026-10-01T06:45:47.523+00:00'::timestamptz, NULL),
  ('a7b5b9fe-6d55-42e1-a756-03149b78ae8c'::uuid, 'd06bc702-377b-41a0-8bfc-3f46ab93941e'::uuid, NULL, 400, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('a80fbcaa-850d-49a2-920e-994ad20e44b1'::uuid, '29bcb556-b593-4353-b462-4c898843de96'::uuid, NULL, 35, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('a8faf14e-51b3-4ed8-b92a-5fe7f448a168'::uuid, '09835c5a-9c0d-481e-84e0-93e513644311'::uuid, NULL, 699, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('a9902728-a303-48b6-9bb0-3dc01516d617'::uuid, 'b5195d51-edb0-4553-84ed-f4f1540bb7e4'::uuid, NULL, 120, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('aa7b409c-88aa-4b49-b8b4-2e5f027ab5f9'::uuid, '55bd316a-89ba-46ef-8dc6-8c892f655469'::uuid, NULL, 15, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('ab03ffec-82b7-4048-9d52-509776e315e3'::uuid, 'ead012da-fd7a-49dc-8855-b604f4da2c97'::uuid, NULL, 299, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('ab455fa2-fe37-4ef4-99fa-215f9571ab86'::uuid, 'e7631f30-a9cc-4d74-be0e-697f0f5d787d'::uuid, NULL, 250, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('ac43a1c5-bde8-40ca-a414-528ca17a7fc1'::uuid, '05c9dfed-4ee5-46a1-8517-ad8777c6bf01'::uuid, NULL, 60, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('ad361ce8-173a-44c1-98ea-980b27cebf95'::uuid, '32cfe929-52ef-4958-8f60-5d35bb0d11aa'::uuid, NULL, 60, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('b08bc55a-ea5a-47fc-b60b-1f3a005c20e4'::uuid, '51e06636-5c0f-441c-99b8-ec9e8a4e245b'::uuid, NULL, 30, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('b235ab3e-8b63-4070-9b39-4365f1550dee'::uuid, '77134901-5c39-4476-869c-f059dbc0fefa'::uuid, NULL, 110, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('b2ac2b89-2d88-4d2c-acb2-258219357860'::uuid, '4801afbe-9509-4e06-8681-6a777709c0de'::uuid, NULL, 199, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('b34e10a3-4061-4795-b0d8-e95f609c109c'::uuid, '788c25f0-d68e-4c0a-b994-7b42a66604be'::uuid, NULL, 999, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('b65e47b2-4d8e-45a9-bdd2-673f0d15804d'::uuid, '0bae201d-2818-4392-84ac-0cd833997f31'::uuid, NULL, 70, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('b6c23204-afb2-4ebd-84f9-9a9a78c8147d'::uuid, '4a6128af-078b-4abd-ba96-4f0ce4909cea'::uuid, NULL, 299, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('b6f39e3f-d737-425d-8fd7-61397f0f265b'::uuid, 'd481cca0-fe69-49ee-9623-899c913d6582'::uuid, NULL, 599, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('b79ae4bb-ddf8-476d-8db7-e63f4d31d63d'::uuid, '66281e81-20ca-4705-90da-a5bbb525faf1'::uuid, NULL, 50, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('b9d171dd-38d2-4847-944c-45074ca10e56'::uuid, '7ef38c5f-e1e1-4719-a645-b24a9cbb5e37'::uuid, NULL, 100, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('b9e094c1-bd51-4963-9df9-0d96433b1a3d'::uuid, '330327aa-4854-430a-99df-894d015b6389'::uuid, NULL, 80, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('bb6ea285-5ff9-47eb-b8ca-fff9285aa5fb'::uuid, '155d2f15-0c08-4a03-9534-dce18bf8ff7d'::uuid, NULL, 80, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('bc39b42f-ec43-4c36-af4a-d20d9034b8b0'::uuid, 'c40b4b05-6105-4034-aa5d-c1516611e51c'::uuid, NULL, 1, '2026-10-09T05:40:36.004+00:00'::timestamptz, NULL),
  ('bc882cff-f0e7-4b1e-9cc1-0720f4c59f87'::uuid, 'd84e9491-18bb-45eb-a76f-44996847155d'::uuid, NULL, 450, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('be909aa5-841b-4eac-ad9f-bec9d5009a59'::uuid, 'f64ef527-32b6-42bc-a133-a3381e8cbfeb'::uuid, NULL, 20, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('becd9d45-793b-4538-84ce-0eda5ff61f23'::uuid, '52847f2a-ea33-45fa-bfbe-1f73557cf282'::uuid, NULL, 80, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('bf9e3713-b274-4e4e-aab2-82e12a6846ef'::uuid, 'b2a05e15-6652-47fd-9004-008aa5b2dc52'::uuid, NULL, 80, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('c13b24f4-2048-471a-9b76-39d802402220'::uuid, '018a2633-a7f9-4b07-888e-e319526aa5d7'::uuid, NULL, 110, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('c198689d-3827-4f14-8b5e-72c3c2bccf6d'::uuid, 'a9e84630-4b45-478d-85ec-363e3b375d04'::uuid, NULL, 50, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('c50c54f0-15b6-48ee-9dd3-eb3bbc92cee1'::uuid, '29970820-04c3-4e64-9d86-42afec27a0a8'::uuid, NULL, 80, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('c553c6ea-01d2-4d0f-a40e-8ff210c1f6fb'::uuid, '41d412a6-4656-4e08-a02c-8b64e8b55551'::uuid, NULL, 20, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('c59e182f-1c47-4199-98d5-0a42531d68d0'::uuid, '5c11aebc-78c4-49c2-927a-0376a0bfafa0'::uuid, NULL, 25, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('c64238a5-0ee9-4f8c-a6b4-5588bc665f2e'::uuid, '01551830-681c-4047-97c3-72b99784f040'::uuid, NULL, 40, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('c67054ef-bed6-4e4b-9c20-a5a93b2ce299'::uuid, '7e1a14c1-f88b-4164-bb2e-48360eb5871f'::uuid, NULL, 699, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('c868503b-9607-466f-90ab-e461b5bc1c53'::uuid, '73c6c78d-afa5-4984-b42d-04716a8a8ea2'::uuid, NULL, 119, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('c9a16034-5b83-4ead-9ea5-08a41ad7f121'::uuid, '8ae8e089-5c51-4d25-8bc3-ac19b1bbd376'::uuid, NULL, 499, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('ca5040f5-297d-47af-890f-aa636ea6ba71'::uuid, 'df2b17c1-00de-416b-8ed2-678c216b25db'::uuid, NULL, 15, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('cab7490b-3801-4e41-9a57-505b0540d063'::uuid, '575504b7-9431-4959-898d-3b1cdb7e9523'::uuid, NULL, 35, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('cb334207-d7c3-4333-9692-9121ddcfe5d6'::uuid, '29970820-04c3-4e64-9d86-42afec27a0a8'::uuid, NULL, 80, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('cd504d00-0fdd-4503-9613-c3e9d2afc5ed'::uuid, '6defa4ed-da19-4b96-81fd-109a9e799197'::uuid, NULL, 249, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('ce11f179-0511-4989-a068-968e202c1e03'::uuid, '7e1a14c1-f88b-4164-bb2e-48360eb5871f'::uuid, NULL, 699, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('cecc8535-67b9-422d-9fba-2e63d4c50ce6'::uuid, '78adbd85-1fd0-4342-b56f-f0fb8530cf6f'::uuid, NULL, 100, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('cf5a014f-9028-41fe-b3e3-ada2331d7097'::uuid, '20e60b10-c71d-424e-a909-8480763e7c0b'::uuid, NULL, 1, '2026-10-15T08:24:45.604+00:00'::timestamptz, NULL),
  ('d0b05b1d-e4f1-49e6-a208-2b1baf8ef8dd'::uuid, '2d48d118-7b40-4e7a-bb8f-cf96c12f77e7'::uuid, NULL, 50, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('d137bd8d-151d-4642-b3db-be7fb03a48d5'::uuid, '59453b0b-0b16-4897-ad5a-bc81958bb101'::uuid, NULL, 40, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('d167a81a-fc60-48ff-94b7-f62d40991532'::uuid, 'd426a184-b2a5-48b4-8fb9-7b55fa29513b'::uuid, NULL, 25, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('d1a05f54-3f98-4502-ab40-f7df65ef8f22'::uuid, 'afd865dd-6e54-441d-8df9-0f8d5eb4a404'::uuid, NULL, 449, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('d1c440a5-dec6-4305-af8b-37139fe50836'::uuid, 'b8792e3a-561f-4b02-9a81-de5b7cc92c19'::uuid, NULL, 20, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('d3fe58ab-d0b0-4d45-9a82-2946b45a4b49'::uuid, 'f63042bd-e924-4b3b-b4a4-22e4e7f84852'::uuid, NULL, 35, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('d6105553-4784-491c-a565-8afdfab9a684'::uuid, '8bb62537-e6d9-495a-9943-cbc77955f13c'::uuid, NULL, 199, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('d7545732-9ca3-4a5f-aeaf-787b32c95118'::uuid, '9006e48a-d503-4701-b88e-8a6a9c0e7e1f'::uuid, NULL, 60, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('d8f88865-1107-4ed9-a13a-17724ed50bcd'::uuid, '62fd0cbd-27d2-4140-8c6e-17a12ee7daf2'::uuid, NULL, 150, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('da46bb56-b5fa-46fd-8ced-ad2a4b0d7968'::uuid, 'd426a184-b2a5-48b4-8fb9-7b55fa29513b'::uuid, NULL, 25, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('da5eb0fc-a4fc-46d8-a668-b099acb6429f'::uuid, '330327aa-4854-430a-99df-894d015b6389'::uuid, NULL, 80, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('db378502-a688-4f65-bcd6-8039f823b24b'::uuid, '003306e9-4ca9-40ce-ad15-6b57308fe694'::uuid, NULL, 1, '2026-10-15T08:25:43.859+00:00'::timestamptz, NULL),
  ('ddcc9375-0c2f-4494-9196-5cc2ec4b3049'::uuid, '77134901-5c39-4476-869c-f059dbc0fefa'::uuid, NULL, 110, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('df2814c0-482d-4046-8dca-dc4170c3e8a5'::uuid, '33a3b663-cc8c-4320-b780-f6258f65b544'::uuid, NULL, 99, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('dfe5157b-f154-4ee5-9078-af4c281be882'::uuid, '5e24e0df-9cab-47f3-b634-8ed14d7411bd'::uuid, NULL, 80, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('e25be35c-10d2-4390-a788-035e21717d9d'::uuid, '0d0e2aad-d7ef-4fd9-a377-82ff69bb8722'::uuid, NULL, 199, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('e363ac3c-ca4f-4579-b34f-c1d59f84a749'::uuid, 'e0ed9702-b708-49bc-b7c2-327733ddfcc4'::uuid, NULL, 99, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('e39696cf-814c-47d5-a26c-8a267b13537f'::uuid, 'a1fb5d76-b795-4821-8da7-4e82a6dd7639'::uuid, NULL, 40, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('e4e44912-78c4-4548-acab-131fedf43f5e'::uuid, '7821e8be-3b87-4654-b98a-8a60fd98b7a4'::uuid, NULL, 40, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('e51721f0-0a26-4603-99f0-f5c9aadcd4b5'::uuid, '0bae201d-2818-4392-84ac-0cd833997f31'::uuid, NULL, 70, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('e55ade86-d233-4f18-975e-19fc47de3195'::uuid, 'bc7fbb79-dbd1-4453-b9ad-24ebe96a47be'::uuid, NULL, 299, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('e609960d-18ab-47db-8c99-83c7dea6b2f1'::uuid, 'a6866a38-b489-4646-9c8a-fade6dda2f7a'::uuid, NULL, 350, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('e65d8937-392d-4d20-8259-382172917e7a'::uuid, 'bdbe081d-8cac-40e9-964f-010c8c182c2f'::uuid, NULL, 150, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('e88543e5-c3fb-4758-9e45-2e1f979623c4'::uuid, '6defa4ed-da19-4b96-81fd-109a9e799197'::uuid, NULL, 249, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('e9af160f-d742-486d-9e20-d87f2a13436e'::uuid, '41d412a6-4656-4e08-a02c-8b64e8b55551'::uuid, NULL, 20, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('e9f5d5e0-2904-4a1b-b026-9592df54f113'::uuid, '2542dffd-604e-4430-8fa4-bb8af413c07a'::uuid, NULL, 549, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('ec086a5e-83da-4836-8d59-c1988691236f'::uuid, '755b9bfd-add8-4f4c-b9a3-15d29a2a43ea'::uuid, NULL, 149, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('ed160f2a-7f5a-44af-ac09-7822d37e4d61'::uuid, '843eb1fd-a28e-4b1d-a6b6-6da5280444bc'::uuid, NULL, 110, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('f20a5ee3-5983-45bf-91cc-bcc16fa07336'::uuid, '5c897e06-2689-4b39-a4f1-a5df15a2d29d'::uuid, NULL, 40, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('f309d5b7-c5cf-4906-982a-abf96d8be402'::uuid, '915bab37-1daa-4cf4-b0a5-46eae30ac9f3'::uuid, NULL, 99, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('f639f59c-79b3-49ff-877c-8b40a571edc1'::uuid, '915bab37-1daa-4cf4-b0a5-46eae30ac9f3'::uuid, NULL, 99, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('f6e6414b-c995-48f2-9cfa-501977ca7312'::uuid, '2b2d98e7-7692-4981-87dd-f0fbf0490a71'::uuid, NULL, 350, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('f7760b6e-d715-4082-9fd5-1c91ec666633'::uuid, '5fde8277-e6c1-40e9-a5f1-5bc2c7f89940'::uuid, NULL, 75, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('f7abea0c-f435-49a4-9a7f-1be087ffa500'::uuid, '888fd5a3-a1b2-4f17-8349-3d54dd425c98'::uuid, NULL, 120, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('f8cf8d67-3572-4c1f-9de1-830129f56035'::uuid, 'd71c6292-d316-4e69-97a9-d70002af47e2'::uuid, NULL, 599, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('fa10ce2d-227b-4c27-ba39-ddb4d5652529'::uuid, '62c7ef77-b744-4610-90db-e1ea1752ab8b'::uuid, NULL, 799, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('faceb05a-ec07-4ad8-ba1d-2c43e93743d3'::uuid, '2fc64d46-bee5-473b-9530-db529cb18698'::uuid, NULL, 149, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('fd01a79d-b4e1-4854-950b-3ef2eab8adae'::uuid, 'df2b17c1-00de-416b-8ed2-678c216b25db'::uuid, NULL, 15, '2026-09-26T08:48:10.325656+00:00'::timestamptz, NULL),
  ('fd9edd9f-a5e8-48a3-96c0-b97809119683'::uuid, 'e78754d5-949d-4df6-85ce-bb7f06c93f4a'::uuid, NULL, 89, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('fe3f7403-88f8-468a-8a86-80111ec7bc51'::uuid, '5e24e0df-9cab-47f3-b634-8ed14d7411bd'::uuid, NULL, 80, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('fe8b870d-6f0a-402e-a3c1-a2f80324e285'::uuid, '641bc022-577b-4734-ba47-23495cf25974'::uuid, NULL, 110, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz),
  ('ffb5b6cb-4c64-4d38-ab8e-1e6e9971e9af'::uuid, '2eba515b-a608-413f-8a78-f6da7addf2ec'::uuid, NULL, 10, '2026-09-26T08:43:08.304541+00:00'::timestamptz, '2026-09-26T08:48:10.325656+00:00'::timestamptz)
ON CONFLICT (id) DO NOTHING;

-- package_services: 0 rows on source (no INSERT statements required)

-- package_service_limits: 0 rows on source (no INSERT statements required)

COMMIT;

-- ============================================================================
-- STAGE 2 — AUTH-DEPENDENT PUBLIC TABLES (STRICTLY BLOCKED)
-- ============================================================================
-- The following tables are intentionally OMITTED from this script because they
-- depend on auth.users(id) and Auth migration is currently BLOCKED pending
-- official Supabase Support confirmation:
--   - public.profiles (54 rows)            -> FK: id REFERENCES auth.users(id)
--   - public.profile_roles (25 rows)       -> FK: profile_id REFERENCES public.profiles(id)
--   - public.facility_employees (1 row)    -> FK: profile_id REFERENCES public.profiles(id)
--   - public.drivers (5 rows)              -> FK: profile_id REFERENCES public.profiles(id)
-- ============================================================================
