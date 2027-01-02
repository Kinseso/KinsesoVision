-- Additive private staff ledger. Rehearse only against disposable DB until release.
-- Owner is the existing account's stable ID and never exposed to any other account.
CREATE TABLE IF NOT EXISTS "StaffShifts" (
 owner text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
 id uuid NOT NULL,
 payload jsonb NOT NULL,
 revision integer NOT NULL CHECK(revision BETWEEN 1 AND 21),
 changed timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id),
 CHECK(jsonb_typeof(payload)='object')
);
REVOKE ALL ON "StaffShifts" FROM PUBLIC;
