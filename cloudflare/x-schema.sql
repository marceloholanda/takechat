-- D1 database "takechat-x" (binding X_DB): the numbers of the workspace's X profiles.
-- X gives them only as files the person downloads, so they live here and not in
-- the Postgres database, which holds what the app reads by itself.

CREATE TABLE IF NOT EXISTS x_account (
  workspace_id TEXT NOT NULL,
  handle TEXT NOT NULL,
  -- Follower total typed at an import, and the day it belongs to. The days in
  -- x_day only say how many came and left.
  followers INTEGER,
  followers_date TEXT,
  -- What x_day already counted for that day when the total was typed.
  followers_day_net INTEGER NOT NULL DEFAULT 0,
  imported_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, handle)
);

CREATE TABLE IF NOT EXISTS x_post (
  workspace_id TEXT NOT NULL,
  handle TEXT NOT NULL,
  id TEXT NOT NULL,
  posted_at TEXT NOT NULL,
  text TEXT NOT NULL,
  has_media INTEGER NOT NULL,
  -- X mixes posts and replies to other people in the same file.
  is_reply INTEGER NOT NULL,
  views INTEGER NOT NULL,
  likes INTEGER NOT NULL,
  comments INTEGER NOT NULL,
  saved INTEGER NOT NULL,
  shares INTEGER NOT NULL,
  PRIMARY KEY (workspace_id, handle, id)
);

CREATE INDEX IF NOT EXISTS x_post_by_date ON x_post (workspace_id, handle, is_reply, posted_at);

CREATE TABLE IF NOT EXISTS x_day (
  workspace_id TEXT NOT NULL,
  handle TEXT NOT NULL,
  date TEXT NOT NULL,
  follows INTEGER NOT NULL,
  unfollows INTEGER NOT NULL,
  PRIMARY KEY (workspace_id, handle, date)
);
