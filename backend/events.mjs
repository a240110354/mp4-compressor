// POST /api/_site/events — the measurement kit's single intake. One helper
// (lib/shipsite-events.ts) reports each event only when it happens: page_view,
// task_start, task_complete, export, cta_click, input_valid, limit_confirmed,
// task_failed, checkout_started, purchase and so on. The route itself never
// 404s: an unparseable or out-of-contract body is a 4xx that names the problem,
// and everything accepted answers 2xx whether or not the row was stored.
import { json } from "./api.mjs";

const NAME_RE = /^[a-z][a-z0-9_]{1,39}$/;

// Events only the Worker itself may record (server-side checkout creation and
// the verified payment webhook, with ids evs_ + 16 lower hex there). A page
// claiming one is rejected, and stored history is never retagged into them.
const SERVER_ONLY = new Set([
  "checkout_started", "checkout_completed", "checkout_expired",
  "purchase", "refund", "paid_task", "payment_failed",
]);

// First-party fields the kit puts in props; anything else is dropped, so a
// caller cannot smuggle identifiers in. In aggregate mode (no session id)
// attempt ids and checkout references are never retained.
const PROP_ALLOW = new Set([
  "site_version_id", "probe", "entrance", "ref", "retry", "sample", "demo",
  "source", "offer_id", "variant", "moment", "plan_id", "reason", "kind",
  "where", "bytes", "ms", "count", "limit", "attempt",
]);
const AGGREGATE_DROP = new Set(["attempt_id", "ref", "plan_id"]);

const MAX_BODY_BYTES = 8192;

function hex16() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Small in-isolate limiter so one visitor cannot flood the table.
const WINDOW_MS = 60_000;
const WINDOW_MAX = 240;
const hits = new Map();
function limited(key) {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.at <= now - WINDOW_MS) {
    hits.set(key, { at: now, n: 1 });
    if (hits.size > 4096) {
      for (const [k, v] of hits) if (v.at <= now - WINDOW_MS) hits.delete(k);
    }
    return false;
  }
  entry.n += 1;
  return entry.n > WINDOW_MAX;
}

function cleanProps(raw, aggregate) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const props = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (count >= 24 || !PROP_ALLOW.has(key)) continue;
    if (aggregate && AGGREGATE_DROP.has(key)) continue;
    if (value === null || value === undefined) continue;
    const type = typeof value;
    if (type !== "string" && type !== "number" && type !== "boolean") continue;
    if (type === "string" && (value.length > 120 || /[<>]/.test(value))) continue;
    props[key] = value;
    count += 1;
  }
  return props;
}

export async function handleEvents(request, env, ctx) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const visitor = request.headers.get("cf-connecting-ip") || "unknown";
  if (limited(visitor)) return json({ error: "rate_limited" }, 429);

  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json({ error: "too_large" }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "bad_request" }, 400);

  const name = typeof body.name === "string" ? body.name : "";
  if (!NAME_RE.test(name)) return json({ error: "bad_name" }, 400);
  if (SERVER_ONLY.has(name)) return json({ error: "server_only_event" }, 400);

  const path = typeof body.path === "string" && body.path.startsWith("/") && body.path.length <= 256
    ? body.path
    : "/";
  const sid = typeof body.sid === "string" && /^[0-9a-f]{8,64}$/i.test(body.sid) ? body.sid.toLowerCase() : "";
  const props = cleanProps(body.props, !sid);

  // A probe or QA visit is marked on the stored row, never dropped, so the
  // table keeps it distinguishable from visitor traffic.
  if (request.headers.has("x-shipsite-probe") || request.headers.has("x-shipsite-qa-visit")) props.probe = 1;

  const id = "evt_" + hex16();
  const occurredAt = new Date().toISOString();

  // A missing or broken binding must not fail a fire-and-forget measurement:
  // the route answers 2xx either way and never 404s or 5xxs the page.
  try {
    const insert = env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(id, name, path, JSON.stringify(props), occurredAt, sid);
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(insert.run());
    else await insert.run();
  } catch (error) {
    try { console.warn("event_store_failed", String((error && error.message) || error).slice(0, 160)); } catch {}
  }
  return json({ ok: true }, 202);
}
