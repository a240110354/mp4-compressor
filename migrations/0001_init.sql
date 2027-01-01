-- MP4 Compressor's own data. The unified sign-in kit (lib/shipsite-auth.mjs)
-- owns account identity and sessions: it probes shipsite_auth_identities and
-- shipsite_sessions, manages shipsite_bridge_identities, and reads paid
-- entitlements from shipsite_plans (client_ref = session id). Those four are
-- created here in the kit's canonical shapes; site code never redefines them.
CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_sub TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_token ON shipsite_sessions(token_hash);

-- Paid entitlements, written only by the verified payment webhook once the
-- owner binds live credentials (client_ref is the kit's session id).
CREATE TABLE IF NOT EXISTS shipsite_plans (
  client_ref TEXT NOT NULL,
  tier TEXT NOT NULL,
  status TEXT NOT NULL,
  current_period_end TEXT NOT NULL,
  subscription_id TEXT,
  updated_at_ms INTEGER
);
CREATE INDEX IF NOT EXISTS idx_shipsite_plans_client ON shipsite_plans(client_ref, status);

CREATE TABLE IF NOT EXISTS presets (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  name TEXT NOT NULL,
  settings TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_presets_user ON presets(user_sub, updated_at);

CREATE TABLE IF NOT EXISTS task_history (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  file_name TEXT,
  limit_mb REAL,
  result_bytes INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_task_history_user ON task_history(user_sub, created_at);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  ip_hash TEXT,
  user_agent TEXT
);
