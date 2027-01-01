-- Measurement events from the site's own kit (lib/shipsite-events.ts), stored
-- by POST /api/_site/events (backend/events.mjs). Append only: rows are
-- inserted once and never updated or deleted; a 90-day purge needs separate
-- owner consent. Server-only events (checkout_started, purchase, refund, ...)
-- are never written here from a page: only the Worker records those, with
-- ids starting evs_.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '/',
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred ON shipsite_events(occurred_at);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name ON shipsite_events(name, occurred_at);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_sid ON shipsite_events(sid);
