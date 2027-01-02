-- Additive, idempotent quota ledger. Apply only before explicitly enabling the model planner.
CREATE TABLE IF NOT EXISTS "KseePlannerQuota" (
 "day" TEXT NOT NULL,
 "subject" TEXT NOT NULL,
 "count" INTEGER NOT NULL DEFAULT 0,
 CONSTRAINT "KseePlannerQuota_pkey" PRIMARY KEY ("day","subject")
);
