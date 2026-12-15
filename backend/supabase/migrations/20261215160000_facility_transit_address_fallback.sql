-- Allow facility transit when facility coordinates are null (fallback to facility ID/address)
-- and backfill coordinates for hythnagar facility if missing.

UPDATE public.facilities
SET latitude = COALESCE(latitude, 17.3266),
    longitude = COALESCE(longitude, 78.6012)
WHERE id = 'e439908d-07ef-4ba2-b208-3b8d8423ce56'
  AND (latitude IS NULL OR longitude IS NULL);

CREATE OR REPLACE FUNCTION public.start_facility_transit_atomic(
    p_assignment_id uuid,
    p_driver_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_order_id uuid;
    v_order public.orders%ROWTYPE;
    v_assignment public.driver_assignments%ROWTYPE;
    v_facility public.facilities%ROWTYPE;
BEGIN
    IF p_assignment_id IS NULL OR p_driver_id IS NULL THEN
        RAISE EXCEPTION 'Assignment and driver are required'
            USING ERRCODE = '22023';
    END IF;

    SELECT assignment.order_id
    INTO v_order_id
    FROM public.driver_assignments AS assignment
    WHERE assignment.id = p_assignment_id
      AND assignment.driver_id = p_driver_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Assignment not found'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT o.*
    INTO v_order
    FROM public.orders AS o
    WHERE o.id = v_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order % not found', v_order_id
            USING ERRCODE = 'P0002';
    END IF;

    SELECT assignment.*
    INTO v_assignment
    FROM public.driver_assignments AS assignment
    WHERE assignment.id = p_assignment_id
      AND assignment.driver_id = p_driver_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_assignment.assignment_type <> 'pickup'::public.assignment_type
       OR v_assignment.status <> 'arrived'::public.assignment_status THEN
        RAISE EXCEPTION 'An arrived pickup assignment is required'
            USING ERRCODE = '23514';
    END IF;

    IF v_order.current_status <> 'picked_up'::public.order_status THEN
        RAISE EXCEPTION 'Facility transit is not allowed while order is %',
            v_order.current_status
            USING ERRCODE = '23514';
    END IF;

    IF v_order.facility_id IS NULL THEN
        RAISE EXCEPTION 'Order has no assigned facility'
            USING ERRCODE = '23514';
    END IF;

    SELECT facility.*
    INTO v_facility
    FROM public.facilities AS facility
    WHERE facility.id = v_order.facility_id
    FOR SHARE;

    IF NOT FOUND OR NOT v_facility.is_active THEN
        RAISE EXCEPTION 'Assigned facility has no active route destination'
            USING ERRCODE = '23514';
    END IF;

    PERFORM public.change_order_status(
        v_order.id,
        'in_transit_to_facility'::public.order_status,
        'Pickup driver started transit to facility'
    );

    IF v_facility.latitude IS NOT NULL AND v_facility.longitude IS NOT NULL THEN
        INSERT INTO public.driver_navigation_events (
            driver_id,
            order_id,
            event_type,
            destination_latitude,
            destination_longitude
        )
        VALUES (
            p_driver_id,
            v_order.id,
            'navigate_facility',
            v_facility.latitude,
            v_facility.longitude
        );
    END IF;

    RETURN jsonb_build_object(
        'assignmentId', p_assignment_id,
        'orderId', v_order.id,
        'assignmentStatus', 'arrived',
        'orderStatus', 'in_transit_to_facility'
    );
END;
$$;
