-- Ensure unique constraints/indexes exist for ON CONFLICT clauses in customer claim RPCs
CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_order_claims_customer_request
  ON public.customer_order_claims(customer_id, client_request_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_claim_photos_storage_path
  ON public.customer_claim_photos(storage_path);
