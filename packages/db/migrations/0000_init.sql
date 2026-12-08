-- Campus Lost & Found — initial schema
-- Authoritative source of truth for constraints and indexes.
-- Idempotent: safe to run more than once.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  dept          TEXT NOT NULL DEFAULT 'Campus Member',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS items (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type          TEXT NOT NULL CHECK (type IN ('Lost', 'Found')),
  status        TEXT NOT NULL DEFAULT 'Open'
                CHECK (status IN ('Open', 'Claim Pending', 'Returned', 'Withdrawn')),
  category      TEXT NOT NULL CHECK (category IN (
                  'Electronics','Bags','ID/Cards','Keys','Clothing',
                  'Books','Accessories','Sports','Other')),
  title         TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 120),
  description   TEXT NOT NULL CHECK (length(description) BETWEEN 10 AND 2000),
  block         TEXT NOT NULL CHECK (block IN (
                  'IT','New IT','Mechanical','Civil','Admin',
                  'MBA','PU College','Library','Canteen','Sports')),
  location      TEXT NOT NULL CHECK (length(location) BETWEEN 2 AND 120),
  occurred_on   DATE NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  is_urgent     BOOLEAN NOT NULL DEFAULT FALSE,
  reported_by   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS item_photos (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id    UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  url        TEXT NOT NULL,
  width      INTEGER,
  height     INTEGER,
  bytes      INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS claims (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id       UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  proof         TEXT NOT NULL CHECK (length(proof) BETWEEN 15 AND 1000),
  contact_phone TEXT,
  status        TEXT NOT NULL DEFAULT 'Pending'
                CHECK (status IN ('Pending','Approved','Rejected','Withdrawn')),
  reviewed_by   UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT claims_one_per_user_per_item UNIQUE (item_id, user_id)
);

-- The database itself refuses a second approved claim on the same item.
CREATE UNIQUE INDEX IF NOT EXISTS claims_one_approved_per_item
  ON claims (item_id) WHERE status = 'Approved';

CREATE TABLE IF NOT EXISTS audit_log (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  detail      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id         BIGSERIAL PRIMARY KEY,
  email      TEXT NOT NULL,
  ip         TEXT NOT NULL,
  succeeded  BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS device_tokens (
  id           BIGSERIAL PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token        TEXT NOT NULL UNIQUE,
  platform     TEXT NOT NULL DEFAULT 'android',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  link       TEXT,
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS items_status_idx      ON items (status);
CREATE INDEX IF NOT EXISTS items_block_idx       ON items (block);
CREATE INDEX IF NOT EXISTS items_category_idx    ON items (category);
CREATE INDEX IF NOT EXISTS items_created_idx     ON items (created_at DESC);
CREATE INDEX IF NOT EXISTS items_reported_by_idx ON items (reported_by);
CREATE INDEX IF NOT EXISTS item_photos_item_idx  ON item_photos (item_id);
CREATE INDEX IF NOT EXISTS claims_item_idx       ON claims (item_id);
CREATE INDEX IF NOT EXISTS claims_user_idx       ON claims (user_id);
CREATE INDEX IF NOT EXISTS login_attempts_email_idx ON login_attempts (email, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_idx   ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_created_idx        ON audit_log (created_at DESC);

-- Typo-tolerant search: "airpod" finds "AirPods Pro".
CREATE INDEX IF NOT EXISTS items_title_trgm_idx
  ON items USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS items_description_trgm_idx
  ON items USING gin (description gin_trgm_ops);
