BEGIN;
CREATE TABLE IF NOT EXISTS "BusinessConfig" (
 revision integer PRIMARY KEY CHECK (revision>0),
 actor text NOT NULL,
 reason text NOT NULL,
 settings jsonb NOT NULL CHECK(jsonb_typeof(settings)='object'),
 prices jsonb NOT NULL CHECK(jsonb_typeof(prices)='object'),
 restored integer REFERENCES "BusinessConfig"(revision),
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "BillingCatalog" (
 price text PRIMARY KEY,
 tier text NOT NULL CHECK(tier IN ('essential','professional','premium')),
 pence integer NOT NULL CHECK(pence>0),
 period text NOT NULL CHECK(period IN ('month','year')),
 live boolean NOT NULL,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "BillingInvoices" (
 invoice text PRIMARY KEY,
 subscription text NOT NULL,
 status text NOT NULL,
 amount integer NOT NULL,
 currency text NOT NULL,
 reason text NOT NULL,
 price text NOT NULL,
 issued timestamptz NOT NULL,
 updated timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON "BusinessConfig","BillingCatalog","BillingInvoices" FROM PUBLIC;
CREATE TABLE IF NOT EXISTS "SubscriptionTerms"(subscription text PRIMARY KEY, price text NOT NULL);
REVOKE ALL ON "SubscriptionTerms" FROM PUBLIC;
COMMIT;
