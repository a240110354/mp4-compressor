// POST /api/_site/contact — the contact page's real storage. The visitor's
// email and message are stored in D1 (shipsite_contact_messages); nothing is
// emailed and nothing is published. Rate limited to 5 messages per hour per
// hashed client address so one visitor cannot flood the operator's inbox.
import { json, sha256Hex } from "./api.mjs";

const RATE_LIMIT_PER_HOUR = 5;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function handleContact(request, env, clientIp) {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const email = String(payload?.email ?? "").trim();
  const message = String(payload?.message ?? "").trim();
  if (!EMAIL_PATTERN.test(email)) {
    return json({ error: "invalid_email" }, 400);
  }
  if (!message || message.length > 5000) {
    return json({ error: "invalid_message" }, 400);
  }
  if (!env.DB) {
    return json({ error: "storage_unavailable" }, 503);
  }
  const ipHash = await sha256Hex(clientIp ?? "unknown");
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const recent = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE ip_hash = ? AND created_at > ?")
    .bind(ipHash, hourAgo)
    .first();
  if ((recent?.n ?? 0) >= RATE_LIMIT_PER_HOUR) {
    return json({ error: "rate_limited" }, 429);
  }
  await env.DB
    .prepare(
      "INSERT INTO shipsite_contact_messages (id, email, message, created_at, ip_hash, user_agent) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(
      crypto.randomUUID(),
      email,
      message,
      new Date().toISOString(),
      ipHash,
      (request.headers.get("user-agent") ?? "").slice(0, 500) || null,
    )
    .run();
  return json({ ok: true }, 201);
}
