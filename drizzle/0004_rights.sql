CREATE TABLE wall_shares (wall TEXT NOT NULL REFERENCES creators(id), post TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, shared INTEGER NOT NULL, PRIMARY KEY(wall,post));
--> statement-breakpoint
CREATE INDEX shares_original ON wall_shares(post);
--> statement-breakpoint
CREATE TABLE credits (post TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE, byline TEXT NOT NULL, receipt TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE fingerprints (digest TEXT PRIMARY KEY, post TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE);
--> statement-breakpoint
CREATE INDEX fingerprints_original ON fingerprints(post);
--> statement-breakpoint
CREATE TABLE rights_reports (post TEXT NOT NULL, reporter TEXT NOT NULL REFERENCES creators(id), details TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(post,reporter));
