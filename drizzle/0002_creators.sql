CREATE TABLE creators (id TEXT PRIMARY KEY, owner TEXT UNIQUE NOT NULL, name TEXT NOT NULL COLLATE NOCASE UNIQUE, bio TEXT NOT NULL, shop TEXT NOT NULL, joined INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE posts (id TEXT PRIMARY KEY, creator TEXT NOT NULL REFERENCES creators(id), caption TEXT NOT NULL, link TEXT NOT NULL, topic TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX posts_time ON posts(created DESC);
--> statement-breakpoint
CREATE TABLE reactions (creator TEXT NOT NULL REFERENCES creators(id), post TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, kind TEXT NOT NULL, PRIMARY KEY(creator,post,kind));
--> statement-breakpoint
CREATE TABLE comments (id TEXT PRIMARY KEY, post TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, creator TEXT NOT NULL REFERENCES creators(id), body TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX replies ON comments(post,created);
--> statement-breakpoint
CREATE TABLE follows (creator TEXT NOT NULL REFERENCES creators(id), target TEXT NOT NULL REFERENCES creators(id), PRIMARY KEY(creator,target));
