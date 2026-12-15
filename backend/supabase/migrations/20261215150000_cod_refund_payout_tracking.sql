-- Extend COD refund workflow with real-money payout tracking (UPI, Bank Transfer, Driver Cash)
-- and customer claim payout preferences.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'refund_status'
      AND e.enumlabel = 'pending_payout'
  ) THEN
    ALTER TYPE public.refund_status ADD VALUE 'pending_payout';
  END IF;
END $$;

ALTER TABLE public.refund_requests
  ADD COLUMN IF NOT EXISTS payout_method text,
  ADD COLUMN IF NOT EXISTS payout_destination jsonb,
  ADD COLUMN IF NOT EXISTS utr_reference text,
  ADD COLUMN IF NOT EXISTS settled_at timestamptz,
  ADD COLUMN IF NOT EXISTS settled_by uuid REFERENCES public.profiles(id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'refund_requests_payout_method_check'
  ) THEN
    ALTER TABLE public.refund_requests
      ADD CONSTRAINT refund_requests_payout_method_check
      CHECK (payout_method IS NULL OR payout_method IN ('upi', 'bank_transfer', 'cash_driver'));
  END IF;
END $$;

ALTER TABLE public.customer_order_claims
  ADD COLUMN IF NOT EXISTS payout_method text,
  ADD COLUMN IF NOT EXISTS payout_details jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'customer_order_claims_payout_method_check'
  ) THEN
    ALTER TABLE public.customer_order_claims
      ADD CONSTRAINT customer_order_claims_payout_method_check
      CHECK (payout_method IS NULL OR payout_method IN ('upi', 'bank_transfer', 'cash_driver'));
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
