// Presets and task history. Per the backend contract these are signed-in,
// paid-tier routes: the free tier answers 403 paid_tier_required. Sessions
// and entitlements follow lib/shipsite-auth.mjs's own storage — a session is
// a shipsite_sessions row whose token_hash matches the signed cookie, and a
// paid tier is an active shipsite_plans row for that session (client_ref)
// whose current_period_end is still ahead.
import { json, sha256Hex } from "./api.mjs";

export const PLAN_LIMITS = {
  free: { max_file_mb: 2048, batch: 1, presets: 0 },
  pro: { max_file_mb: 4096, batch: 10, presets: 20 },
  studio: { max_file_mb: 8192, batch: 50, presets: -1 },
};

function readSessionToken(request) {
  const raw = request.headers.get("cookie") || "";
  for (const piece of raw.split(";")) {
    const eq = piece.indexOf("=");
    if (eq < 0) continue;
    if (piece.slice(0, eq).trim() !== "shipsite_session") continue;
    const value = piece.slice(eq + 1).trim();
    try { return decodeURIComponent(value); } catch { return value; }
  }
  return "";
}

// Resolves the signed-in visitor from the kit's session table, or null.
export async function viewer(request, env) {
  if (!env.DB) return null;
  const token = readSessionToken(request);
  if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return null;
  const tokenHash = await sha256Hex(token);
  let row;
  try {
    row = await env.DB
      .prepare("SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash=? LIMIT 1")
      .bind(tokenHash).first();
  } catch { return null; }
  if (!row) return null;
  const rawExp = row.expires_at;
  let ms = typeof rawExp === "number" ? rawExp : Date.parse(String(rawExp || ""));
  if (typeof rawExp === "number" && ms < 1e12) ms *= 1000;
  if (!Number.isFinite(ms) || ms <= Date.now()) return null;
  let tier = "free";
  try {
    const plan = await env.DB
      .prepare("SELECT tier, current_period_end FROM shipsite_plans WHERE client_ref=? AND status='active' ORDER BY current_period_end DESC LIMIT 1")
      .bind(row.id).first();
    if (plan && typeof plan.tier === "string" && plan.tier !== "free") {
      const until = Date.parse(String(plan.current_period_end || ""));
      if (Number.isFinite(until) && until > Date.now()) tier = plan.tier;
    }
  } catch { /* entitlement table optional */ }
  return { sessionId: row.id, userSub: String(row.user_sub || ""), email: row.user_email || null, tier };
}

async function storageMissing() {
  return json({ error: "storage_unavailable" }, 503);
}

export async function handlePresets(request, env, idPart) {
  if (!env.DB) return storageMissing();
  const who = await viewer(request, env);
  if (!who) return json({ error: "unauthenticated" }, 401);
  if (who.tier === "free") return json({ error: "paid_tier_required" }, 403);
  const method = request.method;

  if (method === "GET" && !idPart) {
    const { results } = await env.DB
      .prepare("SELECT id, name, settings, created_at, updated_at FROM presets WHERE user_sub=? ORDER BY updated_at DESC LIMIT 200")
      .bind(who.userSub).all();
    const items = (results || []).map((row) => {
      let settings = null;
      try { settings = JSON.parse(row.settings); } catch { settings = null; }
      return { id: row.id, name: row.name, settings, created_at: row.created_at, updated_at: row.updated_at };
    });
    return json({ items }, 200);
  }

  if (method === "POST" && !idPart) {
    let body;
    try { body = await request.json(); } catch { return json({ error: "validation_failed" }, 400); }
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 80) return json({ error: "validation_failed" }, 400);
    if (typeof body?.settings !== "object" || body.settings === null || Array.isArray(body.settings)) {
      return json({ error: "validation_failed" }, 400);
    }
    const settings = JSON.stringify(body.settings);
    if (settings.length > 8192) return json({ error: "validation_failed" }, 400);
    const cap = PLAN_LIMITS[who.tier]?.presets ?? 0;
    if (cap >= 0) {
      const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM presets WHERE user_sub=?").bind(who.userSub).first();
      if (count && Number(count.n) >= cap) return json({ error: "preset_limit_reached", limit: cap }, 422);
    }
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await env.DB
      .prepare("INSERT INTO presets (id, user_sub, name, settings, created_at, updated_at) VALUES (?,?,?,?,?,?)")
      .bind(id, who.userSub, name, settings, now, now).run();
    return json({ item: { id, name, settings: body.settings, created_at: now, updated_at: now } }, 201);
  }

  if (method === "DELETE" && idPart) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(idPart)) return json({ error: "validation_failed" }, 400);
    const outcome = await env.DB.prepare("DELETE FROM presets WHERE id=? AND user_sub=?").bind(idPart, who.userSub).run();
    if (!outcome || Number(outcome.meta?.changes ?? 0) === 0) return json({ error: "not_found" }, 404);
    return json({ ok: true }, 200);
  }

  return json({ error: "method_not_allowed" }, 405);
}

export async function handleHistory(request, env) {
  if (!env.DB) return storageMissing();
  const who = await viewer(request, env);
  if (!who) return json({ error: "unauthenticated" }, 401);
  if (who.tier === "free") return json({ error: "paid_tier_required" }, 403);

  if (request.method === "GET") {
    const { results } = await env.DB
      .prepare("SELECT id, file_name, limit_mb, result_bytes, created_at FROM task_history WHERE user_sub=? ORDER BY created_at DESC LIMIT 100")
      .bind(who.userSub).all();
    return json({ items: results || [] }, 200);
  }
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM task_history WHERE user_sub=?").bind(who.userSub).run();
    return json({ ok: true }, 200);
  }
  return json({ error: "method_not_allowed" }, 405);
}
