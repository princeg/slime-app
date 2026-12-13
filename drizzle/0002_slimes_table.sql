DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE slimes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  swirl_color TEXT,
  slime_type TEXT NOT NULL,
  ingredients TEXT NOT NULL,
  bottle_color TEXT NOT NULL,
  bottle_shape TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
