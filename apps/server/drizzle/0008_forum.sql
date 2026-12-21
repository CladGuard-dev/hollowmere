-- Community forum: threads and posts, authored under the poster's game account.
CREATE TABLE IF NOT EXISTS "forum_threads" (
  "id" serial PRIMARY KEY,
  "board" text NOT NULL,
  "author_id" integer NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE,
  "author_name" text NOT NULL,
  "title" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "forum_posts" (
  "id" serial PRIMARY KEY,
  "thread_id" integer NOT NULL REFERENCES "forum_threads"("id") ON DELETE CASCADE,
  "author_id" integer NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE,
  "author_name" text NOT NULL,
  "body" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "forum_threads_board_idx" ON "forum_threads" ("board");
CREATE INDEX IF NOT EXISTS "forum_posts_thread_idx" ON "forum_posts" ("thread_id");
