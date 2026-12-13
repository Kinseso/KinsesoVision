CREATE TABLE records(tenant TEXT NOT NULL, kind TEXT NOT NULL,id TEXT NOT NULL,body TEXT NOT NULL CHECK(json_valid(body)),created INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(tenant,kind,id));
--> statement-breakpoint
CREATE INDEX timeline ON records(tenant,kind,created DESC);
--> statement-breakpoint
CREATE UNIQUE INDEX sequence ON records(tenant,json_extract(body,'$.device'),json_extract(body,'$.sequence')) WHERE kind='uploads';
--> statement-breakpoint
CREATE TABLE limits(actor TEXT PRIMARY KEY,n INTEGER NOT NULL);
