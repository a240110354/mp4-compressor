// Payment routes. The pricing contract has public sales switched off
// (publicSalesAllowed: false in lib/site-config.json) and the owner's live
// Waffo credentials are not bound yet — the contract defers "Waffo live
// credentials bound at launch" to the owner. While that holds, checkout,
// return and portal answer 503 payment_not_connected and the webhook rejects
// every event with 400 bad_signature: nothing is ever written without a
// verified signature. When the owner binds live credentials and turns sales
// on, the checkout/return/webhook flows mount here.
import { PLAN_LIMITS, viewer } from "./account.mjs";

const PLANS = [
  { tier: "pro", available: false, price_month_usd: 5, price_year_usd: 50, limits: PLAN_LIMITS.pro },
  { tier: "studio", available: false, price_month_usd: 15, price_year_usd: 150, limits: PLAN_LIMITS.studio },
];

export async function handlePay(request, env, pathname, respond) {
  if (pathname === "/api/pay/plan" && request.method === "GET") {
    let who = null;
    try { who = env.DB ? await viewer(request, env) : null; } catch { who = null; }
    const tier = who && typeof who.tier === "string" ? who.tier : "free";
    return respond(request, { tier, limits: PLAN_LIMITS[tier] ?? PLAN_LIMITS.free, plans: PLANS }, 200);
  }

  if (pathname === "/api/pay/webhook") {
    // No signing secret is bound while live payments are not set up, so no
    // event can be verified: reject everything and write nothing.
    return respond(request, { error: "bad_signature" }, 400);
  }

  return respond(request, { error: "payment_not_connected" }, 503);
}
