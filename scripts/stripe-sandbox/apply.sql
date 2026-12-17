-- Development branch only. Install atomically as the schema owner.
CREATE TABLE kinseso_test_hook.last_update (
  subscription text PRIMARY KEY,
  created bigint NOT NULL
);
-- next statement
REVOKE ALL ON kinseso_test_hook.last_update FROM PUBLIC, kinseso_test_receiver;
-- next statement
CREATE OR REPLACE FUNCTION kinseso_test_hook.apply_event(e jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  a public."BillingAccount"%ROWTYPE;
  item jsonb := e#>'{items,data,0}';
  tier text;
  expiry bigint;
  started bigint;
  stamp bigint := (e->>'created')::bigint;
  sub text := e->>'id';
  state text := e->>'status';
BEGIN
  IF current_database() <> 'neondb' OR (e->'livemode') IS DISTINCT FROM 'false'::jsonb
     OR coalesce(e->>'event','') !~ '^evt_[a-zA-Z0-9]+$'
     OR coalesce(e->>'customer','') !~ '^cus_[a-zA-Z0-9]+$'
     OR stamp IS NULL OR stamp <= 0 THEN RETURN 'invalid'; END IF;
  SELECT * INTO a FROM public."BillingAccount"
    WHERE "stripeCustomerId"=e->>'customer' FOR UPDATE;
  IF NOT FOUND THEN RETURN 'unmatched'; END IF;
  IF e->>'type'='checkout.session.expired' THEN
    UPDATE public."BillingAccount" SET "checkoutSessionId"=NULL,"checkoutReservedAt"=NULL,"updatedAt"=now()
      WHERE "userId"=a."userId" AND "checkoutSessionId"=sub
        AND "stripeSubscriptionId" IS NULL AND "trialUsedAt" IS NULL;
    RETURN 'expired';
  END IF;
  IF coalesce(e->>'type','') NOT IN ('customer.subscription.created','customer.subscription.updated','customer.subscription.deleted')
     OR coalesce(sub,'') !~ '^sub_[a-zA-Z0-9]+$' OR state IS NULL
     OR (e->>'type'='customer.subscription.deleted' AND state <> 'canceled')
     OR jsonb_array_length(e#>'{items,data}') IS DISTINCT FROM 1
     OR a."stripeSubscriptionId" <> sub THEN RETURN 'ignored'; END IF;
  tier := CASE item#>>'{price,id}'
    WHEN 'price_1UmXIfJQmRqVm2CuQOaTNboP' THEN 'essential'
    WHEN 'price_1UmXIhJQmRqVm2CuiAbbVRKX' THEN 'professional'
    WHEN 'price_1UmXIjJQmRqVm2CuwlA9hAvL' THEN 'premium' END;
  IF tier IS NULL THEN
    SELECT c.tier INTO tier FROM public."BillingCatalog" c WHERE c.price=item#>>'{price,id}' AND NOT c.live;
  END IF;
  IF tier IS NULL THEN RETURN 'ignored'; END IF;
  expiry := CASE WHEN state='trialing' THEN e->>'trial_end'
    ELSE coalesce(item->>'current_period_end',e->>'current_period_end') END;
  started := e->>'trial_start';
  IF state IN ('trialing','active') AND coalesce(expiry,0)<=0 THEN RETURN 'invalid'; END IF;
  INSERT INTO public."BillingWebhookEvent"(id) VALUES (e->>'event') ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN 'duplicate'; END IF;
  IF a.status='canceled' OR (state='active' AND a.status='active' AND a."accessUntil">to_timestamp(expiry) AT TIME ZONE 'UTC' AND
     EXISTS(SELECT 1 FROM kinseso_test_hook.last_update WHERE subscription=sub AND created=stamp)) OR (a.status='active' AND state='trialing') THEN RETURN 'stale'; END IF;
  INSERT INTO kinseso_test_hook.last_update AS last(subscription,created) VALUES (sub,stamp)
    ON CONFLICT (subscription) DO UPDATE SET created=excluded.created WHERE last.created<=excluded.created;
  IF NOT FOUND THEN RETURN 'stale'; END IF;
  INSERT INTO public."SubscriptionTerms"(subscription,price) VALUES(sub,item#>>'{price,id}')
    ON CONFLICT(subscription) DO UPDATE SET price=excluded.price;
  UPDATE public."BillingAccount" SET "stripeSubscriptionId"=sub, plan=tier,status=state,
    "accessUntil"=to_timestamp(expiry) AT TIME ZONE 'UTC',
    "trialUsedAt"=coalesce(a."trialUsedAt",to_timestamp(started) AT TIME ZONE 'UTC'),"updatedAt"=now()
    WHERE "userId"=a."userId";
  RETURN 'applied';
END $$;
-- next statement
REVOKE ALL ON FUNCTION kinseso_test_hook.apply_event(jsonb) FROM PUBLIC;
-- next statement
GRANT EXECUTE ON FUNCTION kinseso_test_hook.apply_event(jsonb) TO kinseso_test_receiver;
