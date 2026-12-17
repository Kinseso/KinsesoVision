-- Synthetic loopback database only.
CREATE TABLE "CreativeAcceptance" AS
SELECT 'dec14-creative-qa' AS campaign, now() AS started, 31 AS reservation_us_cents,
 jsonb_object_agg(kind,jsonb_build_object('ok',true,'maxMicroUSD',100)) AS results
FROM unnest(ARRAY['assistant','script','voice','transcribe','image','edit']) AS kind;
