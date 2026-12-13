CREATE TABLE helpful_replies (reply TEXT PRIMARY KEY REFERENCES comments(id) ON DELETE CASCADE, marked INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE reward_events (event TEXT PRIMARY KEY REFERENCES sandbox_ledger(id),post TEXT NOT NULL,sharing INTEGER NOT NULL,discussion INTEGER NOT NULL,author INTEGER NOT NULL,platform INTEGER NOT NULL,reserve INTEGER NOT NULL, CHECK(min(sharing,discussion,author,platform,reserve)>=0));
--> statement-breakpoint
CREATE INDEX reward_post ON reward_events(post);
