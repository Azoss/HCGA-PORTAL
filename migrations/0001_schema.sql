-- All timestamps are Unix milliseconds.
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  nrp TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  department TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('employee', 'pic', 'gl', 'admin')),
  covers_hc INTEGER NOT NULL DEFAULT 0,
  covers_ga INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  pin_hash TEXT NOT NULL,
  must_change_pin INTEGER NOT NULL DEFAULT 1,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  last_login_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_account ON sessions(account_id);

CREATE TABLE services (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  unit TEXT CHECK (unit IN ('HC', 'GA')),
  url TEXT NOT NULL DEFAULT '',
  contact_name TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  disruption TEXT NOT NULL DEFAULT '',
  visible INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  unit TEXT NOT NULL CHECK (unit IN ('HC', 'GA')),
  name TEXT NOT NULL,
  target_days INTEGER NOT NULL CHECK (target_days BETWEEN 1 AND 90),
  default_pic_id INTEGER REFERENCES accounts(id),
  direct_to_pic INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (unit, name)
);

CREATE TABLE requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT GENERATED ALWAYS AS (unit || '-' || printf('%05d', id)) VIRTUAL,
  -- Made by the form, so a retry on a bad connection cannot submit twice.
  submission_id TEXT NOT NULL UNIQUE,
  unit TEXT NOT NULL CHECK (unit IN ('HC', 'GA')),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  requester_id INTEGER NOT NULL REFERENCES accounts(id),
  pic_id INTEGER REFERENCES accounts(id),
  description TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('new', 'in_progress', 'waiting_info', 'resolved', 'closed', 'rejected')),
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  due_at INTEGER NOT NULL,
  started_at INTEGER,
  resolved_at INTEGER,
  closed_at INTEGER
);
CREATE UNIQUE INDEX requests_number ON requests(number);
CREATE INDEX requests_requester ON requests(requester_id, created_at);
CREATE INDEX requests_pic ON requests(pic_id, status);
CREATE INDEX requests_unit ON requests(unit, status);

CREATE TABLE request_events (
  id INTEGER PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  -- NULL when the portal itself made the change.
  actor_id INTEGER REFERENCES accounts(id),
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  -- The PIC chosen by an 'assign' event.
  pic_id INTEGER REFERENCES accounts(id),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX request_events_request ON request_events(request_id);

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL,
  content_type TEXT NOT NULL
);
CREATE INDEX photos_request ON photos(request_id);

CREATE TABLE notifications (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  -- Which sentence to show. Request content is never stored here.
  kind TEXT NOT NULL,
  read_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX notifications_account ON notifications(account_id, read_at);

CREATE TABLE announcements (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL
);
