BEGIN;
CREATE TABLE IF NOT EXISTS "StudioProjects" (
 owner text NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
 id uuid NOT NULL,
 revision integer NOT NULL CHECK (revision>0),
 body jsonb NOT NULL CHECK (jsonb_typeof(body)='object'),
 updated timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id)
);
CREATE TABLE IF NOT EXISTS "StudioMedia" (
 owner text NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
 id uuid NOT NULL,
 mime text NOT NULL,
 asset bytea NOT NULL CHECK(octet_length(asset) BETWEEN 1 AND 3500000),
 created timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id)
);
REVOKE ALL ON "StudioProjects","StudioMedia" FROM PUBLIC;
CREATE TABLE IF NOT EXISTS "StudioCredits" (
 receipt text PRIMARY KEY,
 owner text NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
 category text NOT NULL CHECK (category IN ('image','voice','text','video')),
 credits integer NOT NULL CHECK (credits BETWEEN 1 AND 500),
 pence integer NOT NULL CHECK (pence>=0),
 actor text NOT NULL,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_credits_owner ON "StudioCredits"(owner,category);
CREATE TABLE IF NOT EXISTS "StudioUsage" (
 reference uuid PRIMARY KEY,
 owner text NOT NULL,
 job text NOT NULL,
 model text NOT NULL,
 category text NOT NULL CHECK (category IN ('image','voice','text','video')),
 supplemental boolean NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner,job),
 FOREIGN KEY(owner,job) REFERENCES "CreativeJobs"(owner,id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS "StudioCharges" (
 reference uuid PRIMARY KEY REFERENCES "StudioUsage"(reference),
 receipt text NOT NULL UNIQUE,
 actual integer NOT NULL CHECK(actual BETWEEN 0 AND 10000000),
 actor text NOT NULL,
 created timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON "StudioCredits","StudioUsage","StudioCharges" FROM PUBLIC;
COMMIT;
