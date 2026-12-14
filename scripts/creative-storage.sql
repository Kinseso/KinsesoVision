-- Apply separately after storage review. No evidence or support data is joined.
BEGIN;
CREATE TABLE IF NOT EXISTS "CreativeJobs" (
 owner text NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
 id text NOT NULL,
 kind text NOT NULL,
 pence integer NOT NULL CHECK (pence>0),
 created timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'running' CHECK(state IN ('running','ready','deleted','failed')),
 mime text,
 asset bytea CHECK(octet_length(asset)<=12000000),
 PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS creative_owner_time ON "CreativeJobs"(owner,created DESC);
CREATE TABLE IF NOT EXISTS "CreativeVideoPurchases" (
 receipt text PRIMARY KEY,
 owner text NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
 credits integer NOT NULL CHECK(credits>0)
);
REVOKE ALL ON "CreativeJobs","CreativeVideoPurchases" FROM PUBLIC;
COMMIT;
