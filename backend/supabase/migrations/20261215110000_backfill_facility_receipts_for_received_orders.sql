-- Backfill completed facility_order_operations receipt rows for any orders
-- already in received_at_facility (e.g. from bulk driver handover) that lack one.
INSERT INTO public.facility_order_operations (
  order_id,
  facility_id,
  current_status,
  operation_type,
  performed_by,
  received_at,
  started_at,
  completed_at
)
SELECT
  o.id,
  o.facility_id,
  'received'::public.facility_operation_status,
  'facility_workflow',
  COALESCE(
    (
      SELECT fe.profile_id
      FROM public.facility_employees AS fe
      WHERE fe.facility_id = o.facility_id
        AND fe.is_active = true
      LIMIT 1
    ),
    (
      SELECT d.profile_id
      FROM public.driver_assignments AS da
      JOIN public.drivers AS d ON d.id = da.driver_id
      WHERE da.order_id = o.id
      ORDER BY da.assigned_at DESC
      LIMIT 1
    )
  ),
  COALESCE(o.updated_at, now()),
  COALESCE(o.updated_at, now()),
  COALESCE(o.updated_at, now())
FROM public.orders AS o
WHERE o.current_status = 'received_at_facility'::public.order_status
  AND o.facility_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.facility_order_operations AS fop
    WHERE fop.order_id = o.id
      AND fop.operation_type = 'facility_workflow'
      AND fop.current_status = 'received'::public.facility_operation_status
      AND fop.completed_at IS NOT NULL
  );
