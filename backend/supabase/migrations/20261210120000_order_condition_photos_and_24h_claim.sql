-- Phase: Garment Condition Photos (Customer Booking + Mandatory Driver Pickup Proof),
-- Automatic 7-Day Photo Retention, and 24-Hour Post-Delivery Return / Claim Policy.
-- Idempotent migration safe for direct execution in Supabase SQL Editor.

-- 1. Create private storage bucket for order condition photos (max 5 MB; JPEG/PNG/WEBP)
INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'order-condition-photos',
  'order-condition-photos',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']::text[];

-- 2. Create public.order_condition_photos table
CREATE TABLE IF NOT EXISTS public.order_condition_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_item_id uuid NULL REFERENCES public.order_items(id) ON DELETE SET NULL,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  uploader_role text NOT NULL CHECK (uploader_role IN ('customer', 'driver')),
  storage_path text NOT NULL UNIQUE,
  caption text NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  deleted_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_condition_photos_order_role
  ON public.order_condition_photos (order_id, uploader_role, created_at);

CREATE INDEX IF NOT EXISTS idx_order_condition_photos_expiry
  ON public.order_condition_photos (expires_at)
  WHERE deleted_at IS NULL;

ALTER TABLE public.order_condition_photos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.order_condition_photos FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.order_condition_photos TO authenticated;
GRANT ALL ON TABLE public.order_condition_photos TO service_role;

DROP POLICY IF EXISTS order_condition_photos_scoped_read ON public.order_condition_photos;
CREATE POLICY order_condition_photos_scoped_read
  ON public.order_condition_photos
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND expires_at > now()
    AND (
      EXISTS (
        SELECT 1
        FROM public.orders o
        JOIN public.customers c ON c.id = o.customer_id
        WHERE o.id = order_condition_photos.order_id
          AND c.profile_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.driver_assignments da
        JOIN public.drivers d ON d.id = da.driver_id
        WHERE da.order_id = order_condition_photos.order_id
          AND d.profile_id = auth.uid()
          AND da.status IN ('assigned', 'accepted', 'en_route', 'arrived', 'completed')
      )
      OR EXISTS (
        SELECT 1
        FROM public.facility_employees fe
        WHERE fe.profile_id = auth.uid()
          AND fe.is_active = true
      )
      OR public.is_admin_or_manager()
    )
  );

-- 3. Enforce mandatory driver pickup proof photos in complete_pickup_otp_verification
CREATE OR REPLACE FUNCTION public.complete_pickup_otp_verification(
  p_order_id uuid,
  p_driver_profile_id uuid,
  p_otp_id uuid,
  p_validated_otp_hash text,
  p_photo_paths text[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := now();
  v_order public.orders%ROWTYPE;
  v_driver public.drivers%ROWTYPE;
  v_assignment public.driver_assignments%ROWTYPE;
  v_otp public.order_otps%ROWTYPE;
  v_reason text;
  v_path text;
  v_driver_photo_count integer := 0;
BEGIN
  IF p_order_id IS NULL OR p_driver_profile_id IS NULL OR p_otp_id IS NULL THEN
    RAISE EXCEPTION 'Order, driver, and OTP identifiers are required'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_order
  FROM public.orders o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found', p_order_id
      USING ERRCODE = 'P0002';
  END IF;

  IF v_order.current_status <> 'pickup_otp_pending'::public.order_status THEN
    RAISE EXCEPTION 'Pickup OTP verification requires order status pickup_otp_pending (current: %)', v_order.current_status
      USING ERRCODE = '23514';
  END IF;

  SELECT *
  INTO v_driver
  FROM public.drivers d
  WHERE d.profile_id = p_driver_profile_id
    AND d.is_active = true
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active driver account not found'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_assignment
  FROM public.driver_assignments da
  WHERE da.order_id = p_order_id
    AND da.driver_id = v_driver.id
    AND da.assignment_type = 'pickup'::public.assignment_type
    AND da.status = 'arrived'::public.assignment_status
  ORDER BY da.accepted_at DESC NULLS LAST, da.assigned_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Arrived pickup assignment not found for driver on order %', p_order_id
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_otp
  FROM public.order_otps oo
  WHERE oo.id = p_otp_id
    AND oo.order_id = p_order_id
    AND oo.otp_type = 'pickup'::public.otp_type
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pickup OTP record not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_otp.verified_at IS NOT NULL THEN
    RAISE EXCEPTION 'Pickup OTP has already been verified'
      USING ERRCODE = '23514';
  END IF;

  IF v_otp.expires_at <= v_now THEN
    RAISE EXCEPTION 'Pickup OTP has expired'
      USING ERRCODE = '23514';
  END IF;

  IF COALESCE(v_otp.attempt_count, 0) >= 5 THEN
    RAISE EXCEPTION 'Pickup OTP attempts exceeded'
      USING ERRCODE = '23514';
  END IF;

  IF v_otp.otp_hash IS DISTINCT FROM p_validated_otp_hash THEN
    RAISE EXCEPTION 'Pickup OTP hash mismatch'
      USING ERRCODE = '23514';
  END IF;

  IF p_photo_paths IS NOT NULL AND array_length(p_photo_paths, 1) > 5 THEN
    RAISE EXCEPTION 'At most 5 pickup condition photos are allowed per order'
      USING ERRCODE = '22023';
  END IF;

  IF p_photo_paths IS NOT NULL AND COALESCE(array_length(p_photo_paths, 1), 0) > 0 THEN
    FOREACH v_path IN ARRAY p_photo_paths LOOP
      IF v_path IS NULL
         OR length(v_path) > 1024
         OR v_path !~ ('^' || p_order_id::text || '/driver/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|jpeg|png|webp)$') THEN
        RAISE EXCEPTION 'Invalid pickup condition photo path format'
          USING ERRCODE = '22023';
      END IF;

      PERFORM 1
      FROM storage.objects so
      WHERE so.bucket_id = 'order-condition-photos'
        AND so.name = v_path
      FOR KEY SHARE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Uploaded pickup condition photo object not found in storage'
          USING ERRCODE = '23514';
      END IF;

      INSERT INTO public.order_condition_photos (
        order_id,
        uploaded_by,
        uploader_role,
        storage_path,
        expires_at
      )
      VALUES (
        p_order_id,
        p_driver_profile_id,
        'driver',
        v_path,
        v_now + interval '7 days'
      )
      ON CONFLICT (storage_path) DO NOTHING;
    END LOOP;
  END IF;

  SELECT count(*)::integer
  INTO v_driver_photo_count
  FROM public.order_condition_photos ocp
  WHERE ocp.order_id = p_order_id
    AND ocp.uploader_role = 'driver'
    AND ocp.deleted_at IS NULL
    AND ocp.expires_at > v_now;

  IF v_driver_photo_count < 1 THEN
    RAISE EXCEPTION 'At least one pickup condition photo is required before completing pickup.'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.order_otps
  SET
    verified_at = v_now,
    verified_by = p_driver_profile_id
  WHERE id = v_otp.id;

  v_reason := format(
    'Pickup OTP verified with %s condition photo(s) (assignment %s)',
    v_driver_photo_count,
    v_assignment.id
  );

  PERFORM public.change_order_status(
    p_order_id,
    'picked_up'::public.order_status,
    v_reason
  );

  UPDATE public.order_status_history
  SET changed_by = p_driver_profile_id
  WHERE order_id = p_order_id
    AND to_status = 'picked_up'::public.order_status
    AND reason = v_reason
    AND changed_by IS NULL;

  RETURN jsonb_build_object(
    'verified', true,
    'orderId', p_order_id,
    'otpType', 'pickup',
    'orderStatus', 'picked_up',
    'photoCount', v_driver_photo_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_pickup_otp_verification(uuid, uuid, uuid, text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_pickup_otp_verification(uuid, uuid, uuid, text, text[]) TO service_role;

-- 4. Update post-delivery return / claim policy from 7 days to 24 hours
INSERT INTO public.system_configurations (config_key, config_value)
VALUES
  ('claim_period_days', '{"days":1}'::jsonb),
  ('claim_period_hours', '{"hours":24}'::jsonb)
ON CONFLICT (config_key) DO UPDATE
SET
  config_value = EXCLUDED.config_value,
  updated_at = now();

CREATE OR REPLACE FUNCTION public.change_order_status(
    p_order_id uuid,
    p_new_status public.order_status,
    p_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_old public.order_status;
BEGIN
    SELECT o.current_status
    INTO v_old
    FROM public.orders o
    WHERE o.id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Order % not found',
            p_order_id
            USING ERRCODE = 'P0002';
    END IF;

    -- Same-state request is a no-op.
    IF v_old IS NOT DISTINCT FROM p_new_status THEN
        RETURN;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.order_status_transitions ost
        WHERE ost.from_status = v_old
          AND ost.to_status = p_new_status
    ) THEN
        RAISE EXCEPTION
            'Invalid order status transition: % -> %',
            v_old,
            p_new_status
            USING ERRCODE = '23514';
    END IF;

    UPDATE public.orders
    SET
        current_status = p_new_status,
        updated_at = now(),
        delivered_at =
            CASE
                WHEN p_new_status = 'delivered'::public.order_status
                THEN COALESCE(delivered_at, now())
                ELSE delivered_at
            END,
        claim_deadline_at =
            CASE
                WHEN p_new_status = 'delivered'::public.order_status
                THEN COALESCE(claim_deadline_at, now() + interval '24 hours')
                ELSE claim_deadline_at
            END
    WHERE id = p_order_id;

    INSERT INTO public.order_status_history (
        order_id,
        from_status,
        to_status,
        changed_by,
        reason
    )
    VALUES (
        p_order_id,
        v_old,
        p_new_status,
        auth.uid(),
        p_reason
    );
END;
$$;

REVOKE ALL ON FUNCTION public.change_order_status(uuid, public.order_status, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_order_status(uuid, public.order_status, text) TO service_role;

CREATE OR REPLACE FUNCTION public.complete_delivery_atomic(
    p_order_id uuid,
    p_driver_profile_id uuid,
    p_otp_id uuid,
    p_validated_otp_hash text,
    p_photo_path text DEFAULT NULL,
    p_latitude numeric DEFAULT NULL,
    p_longitude numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_now timestamptz := now();
    v_order public.orders%ROWTYPE;
    v_driver public.drivers%ROWTYPE;
    v_assignment public.driver_assignments%ROWTYPE;
    v_otp public.order_otps%ROWTYPE;
    v_claim_deadline_at timestamptz;
    v_delivered_reason text;
    v_claim_reason text;
    v_photo_regex text;
BEGIN
    IF p_order_id IS NULL OR p_driver_profile_id IS NULL OR p_otp_id IS NULL THEN
        RAISE EXCEPTION 'Order, driver, and OTP identifiers are required'
            USING ERRCODE = '22023';
    END IF;

    IF p_photo_path IS NOT NULL THEN
        v_photo_regex := '^' || p_order_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|jpeg|png|webp)$';
        IF length(p_photo_path) > 1024 OR p_photo_path !~ v_photo_regex THEN
            RAISE EXCEPTION 'Invalid delivery proof photo path format'
                USING ERRCODE = '22023';
        END IF;
    END IF;

    SELECT *
    INTO v_order
    FROM public.orders o
    WHERE o.id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order % not found', p_order_id
            USING ERRCODE = 'P0002';
    END IF;

    IF v_order.current_status <> 'delivery_otp_pending'::public.order_status THEN
        RAISE EXCEPTION 'Delivery completion requires order status delivery_otp_pending (current: %)', v_order.current_status
            USING ERRCODE = '23514';
    END IF;

    SELECT *
    INTO v_driver
    FROM public.drivers d
    WHERE d.profile_id = p_driver_profile_id
      AND d.is_active = true
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active driver account not found'
            USING ERRCODE = '42501';
    END IF;

    SELECT *
    INTO v_assignment
    FROM public.driver_assignments da
    WHERE da.order_id = p_order_id
      AND da.driver_id = v_driver.id
      AND da.assignment_type = 'delivery'::public.assignment_type
      AND da.status = 'arrived'::public.assignment_status
    ORDER BY da.accepted_at DESC NULLS LAST, da.assigned_at DESC
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Arrived delivery assignment not found for driver on order %', p_order_id
            USING ERRCODE = '42501';
    END IF;

    SELECT *
    INTO v_otp
    FROM public.order_otps oo
    WHERE oo.id = p_otp_id
      AND oo.order_id = p_order_id
      AND oo.otp_type = 'delivery'::public.otp_type
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Delivery OTP record not found'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_otp.verified_at IS NOT NULL THEN
        RAISE EXCEPTION 'Delivery OTP has already been verified'
            USING ERRCODE = '23514';
    END IF;

    IF v_otp.expires_at <= v_now THEN
        RAISE EXCEPTION 'Delivery OTP has expired'
            USING ERRCODE = '23514';
    END IF;

    IF COALESCE(v_otp.attempt_count, 0) >= 5 THEN
        RAISE EXCEPTION 'Delivery OTP attempts exceeded'
            USING ERRCODE = '23514';
    END IF;

    IF v_otp.otp_hash IS DISTINCT FROM p_validated_otp_hash THEN
        RAISE EXCEPTION 'Delivery OTP hash mismatch'
            USING ERRCODE = '23514';
    END IF;

    IF p_photo_path IS NOT NULL THEN
        PERFORM 1
        FROM storage.objects so
        WHERE so.bucket_id = 'delivery-proofs'
          AND so.name = p_photo_path
        FOR KEY SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Uploaded delivery proof photo object not found in storage'
                USING ERRCODE = '23514';
        END IF;

        INSERT INTO public.delivery_proofs (
            order_id,
            driver_id,
            photo_path,
            otp_verified,
            latitude,
            longitude,
            delivered_at
        )
        VALUES (
            p_order_id,
            v_driver.id,
            p_photo_path,
            true,
            p_latitude,
            p_longitude,
            v_now
        );
    END IF;

    UPDATE public.order_otps
    SET
        verified_at = v_now,
        verified_by = p_driver_profile_id
    WHERE id = v_otp.id;

    UPDATE public.driver_assignments
    SET
        status = 'completed'::public.assignment_status,
        completed_at = COALESCE(completed_at, v_now),
        updated_at = v_now
    WHERE id = v_assignment.id;

    v_delivered_reason := format(
        'Delivery OTP verified (assignment %s)',
        v_assignment.id
    );

    PERFORM public.change_order_status(
        p_order_id,
        'delivered'::public.order_status,
        v_delivered_reason
    );

    UPDATE public.order_status_history
    SET changed_by = p_driver_profile_id
    WHERE order_id = p_order_id
      AND to_status = 'delivered'::public.order_status
      AND reason = v_delivered_reason
      AND changed_by IS NULL;

    v_claim_reason := format(
        '24-hour delivery claim period started (assignment %s)',
        v_assignment.id
    );

    PERFORM public.change_order_status(
        p_order_id,
        'claim_period_active'::public.order_status,
        v_claim_reason
    );

    UPDATE public.order_status_history
    SET changed_by = p_driver_profile_id
    WHERE order_id = p_order_id
      AND to_status = 'claim_period_active'::public.order_status
      AND reason = v_claim_reason
      AND changed_by IS NULL;

    SELECT o.claim_deadline_at
    INTO v_claim_deadline_at
    FROM public.orders o
    WHERE o.id = p_order_id;

    RETURN jsonb_build_object(
        'verified', true,
        'orderId', p_order_id,
        'orderStatus', 'claim_period_active',
        'otpType', 'delivery',
        'photoPath', p_photo_path,
        'claimPeriodHours', 24,
        'claimPeriodDays', 1,
        'claimDeadlineAt', v_claim_deadline_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_delivery_atomic(uuid, uuid, uuid, text, text, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_delivery_atomic(uuid, uuid, uuid, text, text, numeric, numeric) TO service_role;
