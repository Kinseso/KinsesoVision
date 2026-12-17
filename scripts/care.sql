-- Development pilot. No patient identifiers, journal data or free text.
CREATE TABLE IF NOT EXISTS "CareRequests" (
 id uuid PRIMARY KEY,
 owner text NOT NULL,
 recipients text[] NOT NULL,
 payload bytea NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL DEFAULT now()+interval '30 days'
);
CREATE INDEX IF NOT EXISTS care_owner_created ON "CareRequests"(owner,created DESC);
CREATE INDEX IF NOT EXISTS care_recipients ON "CareRequests" USING gin(recipients);
CREATE INDEX IF NOT EXISTS care_expiry ON "CareRequests"(expires);
REVOKE ALL ON "CareRequests" FROM PUBLIC;
