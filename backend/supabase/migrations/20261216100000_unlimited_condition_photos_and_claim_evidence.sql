-- Remove the 5-image cap on driver pickup and customer garment condition photos
-- while preserving the minimum 1 photo requirement for driver pickup verification,
-- 5 MB per-image storage limit, and 7-day retention expiry.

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
