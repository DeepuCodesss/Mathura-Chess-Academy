ALTER TABLE tournaments ADD COLUMN registration_mode TEXT NOT NULL DEFAULT 'enquiry' CHECK (registration_mode IN ('native','external','enquiry','closed'));
ALTER TABLE tournaments ADD COLUMN details_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE tournaments ADD COLUMN payment_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE tournaments ADD COLUMN results_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE tournaments ADD COLUMN eligibility_cutoff TEXT NOT NULL DEFAULT '';
ALTER TABLE tournaments ADD COLUMN capacity INTEGER;

CREATE TABLE IF NOT EXISTS organiser_sessions (
  token_hash TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  reference TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('reserved','payment-review','confirmed','correction-requested','rejected','withdrawn','eligibility-review','import-review')),
  status_token_hash TEXT NOT NULL UNIQUE,
  submission_key TEXT NOT NULL UNIQUE,
  identity_key TEXT NOT NULL DEFAULT '',
  player_name TEXT NOT NULL,
  age_at_cutoff INTEGER NOT NULL CHECK (age_at_cutoff BETWEEN 0 AND 120),
  age_group TEXT NOT NULL,
  guardian_phone TEXT NOT NULL DEFAULT '',
  fide_id TEXT NOT NULL DEFAULT '',
  club TEXT NOT NULL DEFAULT '',
  guardian_approved INTEGER NOT NULL DEFAULT 0,
  public_opt_in INTEGER NOT NULL DEFAULT 0,
  public_show_fide INTEGER NOT NULL DEFAULT 0,
  public_show_club INTEGER NOT NULL DEFAULT 0,
  public_name TEXT NOT NULL DEFAULT '',
  eligibility_review INTEGER NOT NULL DEFAULT 0,
  source_type TEXT NOT NULL DEFAULT 'native' CHECK (source_type IN ('native','offline','imported')),
  source_player_key TEXT,
  title TEXT NOT NULL DEFAULT '',
  standard_rating INTEGER,
  rapid_rating INTEGER,
  blitz_rating INTEGER,
  rating_source TEXT NOT NULL DEFAULT '',
  rating_as_of TEXT NOT NULL DEFAULT '',
  reserved_until TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (source_type != 'imported' OR source_player_key IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS registrations_event_status_idx ON registrations(tournament_id, status);
CREATE INDEX IF NOT EXISTS registrations_lookup_idx ON registrations(tournament_id, player_name, fide_id, reference);
CREATE UNIQUE INDEX IF NOT EXISTS registrations_source_player_unique ON registrations(tournament_id, source_player_key) WHERE source_player_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id INTEGER NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  method TEXT NOT NULL CHECK (method IN ('upi','offline','free')),
  utr TEXT NOT NULL DEFAULT '',
  utr_normalized TEXT NOT NULL DEFAULT '',
  proof_upload_id INTEGER,
  status TEXT NOT NULL CHECK (status IN ('awaiting-payment','submitted','verified','correction-requested','rejected','conflict','reversed')),
  duplicate_reference INTEGER NOT NULL DEFAULT 0,
  exception_code TEXT NOT NULL DEFAULT '',
  verified_amount INTEGER,
  reason TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS payments_review_idx ON payments(status, created_at);
CREATE INDEX IF NOT EXISTS payments_utr_idx ON payments(utr_normalized);

CREATE TABLE IF NOT EXISTS uploads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  upload_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('brochure','payment-qr','payment-proof')),
  storage_name TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  tournament_id INTEGER REFERENCES tournaments(id) ON DELETE CASCADE,
  registration_id INTEGER REFERENCES registrations(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  deleted_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  before_json TEXT NOT NULL DEFAULT '{}',
  after_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_subject_idx ON audit_log(subject_type, subject_id, created_at);

CREATE TABLE IF NOT EXISTS registration_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id INTEGER NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  reason TEXT NOT NULL,
  previous_json TEXT NOT NULL,
  next_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS import_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('chess-results','chess-com','file')),
  provider_id TEXT NOT NULL,
  group_name TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  last_success_at TEXT NOT NULL DEFAULT '',
  last_attempt_at TEXT NOT NULL DEFAULT '',
  last_error TEXT NOT NULL DEFAULT '',
  last_imported_count INTEGER NOT NULL DEFAULT 0,
  last_changed_count INTEGER NOT NULL DEFAULT 0,
  found_json TEXT NOT NULL DEFAULT '{}',
  missing_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  UNIQUE(tournament_id, provider, provider_id, group_name)
);

CREATE TABLE IF NOT EXISTS imported_players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER NOT NULL REFERENCES import_sources(id) ON DELETE CASCADE,
  external_key TEXT NOT NULL,
  name TEXT NOT NULL,
  fide_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  rating INTEGER,
  rating_kind TEXT NOT NULL DEFAULT '',
  club TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  rank INTEGER,
  points REAL,
  tie_breaks_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'review' CHECK (status IN ('review','confirmed','ignored')),
  public_show_fide INTEGER NOT NULL DEFAULT 0,
  public_show_club INTEGER NOT NULL DEFAULT 0,
  linked_registration_id INTEGER REFERENCES registrations(id) ON DELETE SET NULL,
  overrides_json TEXT NOT NULL DEFAULT '{}',
  source_updated_at TEXT NOT NULL DEFAULT '',
  last_seen_at TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  UNIQUE(source_id, external_key)
);
CREATE INDEX IF NOT EXISTS imported_players_review_idx ON imported_players(source_id, status);

CREATE TABLE IF NOT EXISTS pairing_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  source_id INTEGER REFERENCES import_sources(id) ON DELETE SET NULL,
  group_name TEXT NOT NULL,
  round_number INTEGER NOT NULL,
  board_number INTEGER,
  white_name TEXT NOT NULL DEFAULT '',
  black_name TEXT NOT NULL DEFAULT '',
  result TEXT NOT NULL DEFAULT '',
  white_points REAL,
  black_points REAL,
  source_key TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  UNIQUE(tournament_id, group_name, round_number, board_number, source_key)
);

CREATE TABLE IF NOT EXISTS standings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  source_id INTEGER REFERENCES import_sources(id) ON DELETE SET NULL,
  group_name TEXT NOT NULL,
  round_number INTEGER,
  rank INTEGER,
  player_name TEXT NOT NULL,
  fide_id TEXT NOT NULL DEFAULT '',
  points REAL,
  tie_breaks_json TEXT NOT NULL DEFAULT '[]',
  source_key TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  UNIQUE(tournament_id, group_name, round_number, source_key)
);

CREATE TABLE IF NOT EXISTS import_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER REFERENCES import_sources(id) ON DELETE SET NULL,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL,
  provider TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL,
  imported_rows INTEGER NOT NULL DEFAULT 0,
  changed_rows INTEGER NOT NULL DEFAULT 0,
  conflicts_json TEXT NOT NULL DEFAULT '[]',
  failures_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);
