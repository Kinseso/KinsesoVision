-- Development branch only. Provision a restricted login separately.
DO $setup$
BEGIN
  IF current_setting('neon.branch_id',true) IS DISTINCT FROM 'br-winter-bonus-abqrnwis' THEN
    RAISE EXCEPTION 'Wrong branch';
  END IF;
  CREATE SCHEMA IF NOT EXISTS kinseso_bacs_qa;
  REVOKE ALL ON SCHEMA kinseso_bacs_qa FROM PUBLIC;
  CREATE TABLE IF NOT EXISTS kinseso_bacs_qa.runs(
    ref text PRIMARY KEY CHECK(ref ~ '^[a-f0-9]{32}$'),state jsonb NOT NULL DEFAULT '{}',updated_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE IF NOT EXISTS kinseso_bacs_qa.receipts(
    source text CHECK(source IN ('sandbox','replay')),
    event_hash text CHECK(event_hash ~ '^[a-f0-9]{64}$'),
    resource_hash text NOT NULL CHECK(resource_hash ~ '^[a-f0-9]{64}$'),
    kind text NOT NULL CHECK(kind IN ('payments','mandates','subscriptions','billing_requests')),
    action text NOT NULL CHECK(action ~ '^[a-z_]{1,64}$'),
    received_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(source,event_hash));
  CREATE OR REPLACE FUNCTION kinseso_bacs_qa.accept_events(channel text,batch jsonb)
  RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $function$
  DECLARE n integer;
  BEGIN
    IF current_setting('neon.branch_id',true) IS DISTINCT FROM 'br-winter-bonus-abqrnwis' OR
       jsonb_array_length(batch) NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'Invalid delivery'; END IF;
    INSERT INTO kinseso_bacs_qa.receipts(source,event_hash,resource_hash,kind,action)
      SELECT channel,e->>'event',e->>'resource',e->>'kind',e->>'action'
      FROM jsonb_array_elements(batch) AS e
      ON CONFLICT(source,event_hash) DO NOTHING;
    GET DIAGNOSTICS n = ROW_COUNT;
    RETURN n;
  END $function$;
  REVOKE ALL ON FUNCTION kinseso_bacs_qa.accept_events(text,jsonb) FROM PUBLIC;
  GRANT USAGE ON SCHEMA kinseso_bacs_qa TO kinseso_bacs_receiver;
  GRANT EXECUTE ON FUNCTION kinseso_bacs_qa.accept_events(text,jsonb) TO kinseso_bacs_receiver;
END $setup$;
