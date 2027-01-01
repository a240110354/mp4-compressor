// The site's /api router. Order matters: the platform's unified sign-in kit
// answers the auth routes when the broker bridge is bound (and the inert
// unified-status probe always); the site fallbacks below answer them when it
// is not. Then payments, account data and contact. API clients get JSON; a
// visitor who opens one of these addresses in a browser gets a short human
// page instead of raw JSON, with the same status code either way.
import { json } from "./api.mjs";
import { handleContact } from "./contact.mjs";
import { handleEvents } from "./events.mjs";
import { handlePay } from "./pay.mjs";
import { handlePresets, handleHistory } from "./account.mjs";
import { handleShipsiteAuth } from "../lib/shipsite-auth.mjs";

function wantsHtml(request) {
  const accept = (request.headers.get("accept") || "").toLowerCase();
  if (!accept.includes("text/html")) return false;
  const fetchHint = (request.headers.get("x-requested-with") || "").toLowerCase() === "fetch";
  const secFetch = (request.headers.get("sec-fetch-mode") || "").toLowerCase();
  return !fetchHint && secFetch !== "cors" && secFetch !== "no-cors";
}

// A one-screen human page for someone who opens an API address directly.
function humanPage(title, line, status) {
  const body = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title} — MP4 Compressor</title>
<style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#10141c;color:#e8ecf4}
main{max-width:34rem;padding:2rem}h1{font-size:1.25rem;margin:0 0 .75rem}p{line-height:1.6;margin:0 0 1rem}
a{color:#8ab4ff}</style>
<main><h1>${title}</h1><p>${line}</p><p><a href="/">Back to MP4 Compressor</a></p></main>`;
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

function respond(request, data, status = 200) {
  if (wantsHtml(request)) {
    const lines = {
      400: ["That request was not valid", "The address was opened with something it cannot act on. Nothing was changed."],
      401: ["Sign-in required", "This part of the site only answers for a signed-in account. Sign in from the home page first."],
      403: ["A paid plan is needed for this", "Saved presets and job history belong to the Pro and Studio plans. The compression tool itself stays free."],
      404: ["Nothing is served here", "This site does not have an interface at the address you opened."],
      405: ["Wrong request type", "This address does not accept that kind of request."],
      422: ["The preset space is full", "This plan keeps a fixed number of saved presets. Delete one to make room, or move up a plan."],
      503: ["Not connected yet", "This part of the site is not connected yet, so it cannot answer right now. The compression tool itself keeps working."],
    };
    const [title, line] = lines[status] || ["Notice", "Nothing is served at this address."];
    return humanPage(title, line, status);
  }
  return json(data, status);
}

const AUTH_UNAVAILABLE = "/?sign_in=unavailable";

export async function handleApi(request, env, ctx) {
  let pathname;
  try {
    pathname = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
  } catch { return null; }
  if (!pathname.startsWith("/api/")) return null;

  // Platform unified sign-in: serves /api/auth/* and the inert status probe
  // when the broker bridge is bound; returns null for all of them when not.
  try {
    const auth = await handleShipsiteAuth(request, env, {});
    if (auth) return auth;
  } catch { /* fall through to the site's own handlers */ }

  if (pathname === "/api/auth/config") return respond(request, { provider: "google", client_mounted: false }, 200);
  if (pathname === "/api/auth/google/start" || pathname === "/api/auth/google/callback") {
    const dest = new URL(AUTH_UNAVAILABLE, request.url).toString();
    return new Response(null, { status: 302, headers: { Location: dest } });
  }
  if (pathname === "/api/auth/me") return respond(request, { signedIn: false }, 401);
  if (pathname === "/api/auth/logout" && (request.method === "POST" || request.method === "GET")) {
    const headers = new Headers({ "Cache-Control": "no-store", Pragma: "no-cache" });
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
    headers.append("Set-Cookie", `shipsite_session=; Path=/; SameSite=Lax${secure}; Max-Age=0`);
    headers.set("Content-Type", "application/json");
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }

  if (pathname.startsWith("/api/pay/")) return handlePay(request, env, pathname, respond);

  if (pathname === "/api/presets") return handlePresets(request, env, "", respond);
  if (pathname.startsWith("/api/presets/")) {
    let idPart = "";
    try { idPart = decodeURIComponent(pathname.slice("/api/presets/".length)); } catch { idPart = ""; }
    return handlePresets(request, env, idPart, respond);
  }
  if (pathname === "/api/history") return handleHistory(request, env, respond);

  if (pathname === "/api/_site/contact" && request.method === "POST") {
    const response = await handleContact(request, env);
    if (!wantsHtml(request)) return response;
    const data = await response.json().catch(() => ({ ok: false }));
    return respond(request, data, response.status);
  }

  // The measurement kit's single intake. Before the fallthrough: a page's
  // fire-and-forget event must never come back as the site's 404 page.
  if (pathname === "/api/_site/events") return handleEvents(request, env, ctx);

  return respond(request, { error: "not_found" }, 404);
}
