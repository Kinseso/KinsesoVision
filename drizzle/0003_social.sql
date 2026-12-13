CREATE TABLE partners (creator TEXT PRIMARY KEY REFERENCES creators(id), joined INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE offers (post TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE, price INTEGER NOT NULL, premium TEXT NOT NULL, ads INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE campaigns (id TEXT PRIMARY KEY,sponsor TEXT NOT NULL REFERENCES creators(id),brand TEXT NOT NULL,copy TEXT NOT NULL,budget INTEGER NOT NULL,active INTEGER NOT NULL,created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE impressions (campaign TEXT NOT NULL REFERENCES campaigns(id),viewer TEXT NOT NULL,post TEXT NOT NULL,started INTEGER NOT NULL,PRIMARY KEY(campaign,viewer,post));
--> statement-breakpoint
CREATE TABLE sandbox_ledger (id TEXT PRIMARY KEY,recipient TEXT NOT NULL REFERENCES creators(id),payer TEXT NOT NULL,kind TEXT NOT NULL,post TEXT NOT NULL,campaign TEXT NOT NULL,gross INTEGER NOT NULL,net INTEGER NOT NULL,created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX ledger_owner ON sandbox_ledger(recipient,created);
--> statement-breakpoint
CREATE INDEX ledger_budget ON sandbox_ledger(campaign);
--> statement-breakpoint
CREATE UNIQUE INDEX unlock_once ON sandbox_ledger(payer,post) WHERE kind='unlock';
--> statement-breakpoint
CREATE UNIQUE INDEX read_once ON sandbox_ledger(payer,campaign,recipient) WHERE kind='ad';
--> statement-breakpoint
CREATE TABLE reply_parent (reply TEXT PRIMARY KEY REFERENCES comments(id) ON DELETE CASCADE,parent TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE);
