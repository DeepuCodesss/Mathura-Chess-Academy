CREATE TABLE IF NOT EXISTS tournaments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  occasion TEXT NOT NULL DEFAULT '',
  starts TEXT NOT NULL,
  venue TEXT NOT NULL DEFAULT '',
  directions_url TEXT NOT NULL DEFAULT '',
  registration_deadline TEXT NOT NULL DEFAULT '',
  categories_json TEXT NOT NULL,
  fee INTEGER NOT NULL CHECK (fee >= 0),
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'open', 'closed', 'cancelled', 'archived')),
  registration_url TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  brochure_url TEXT NOT NULL DEFAULT '',
  results_a_url TEXT NOT NULL DEFAULT '',
  results_b_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);
