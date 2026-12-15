// billing: starts a Stripe Checkout for Fortune Jobs AI Pro, or opens the Stripe customer portal
// (change card, cancel). Signed-in users only. Deploy with --no-verify-jwt: the token is checked here.
// Secret: STRIPE_SECRET_KEY (a test key, sk_test_…, until real payments are switched on).
// The $9.99/month price is created once in Stripe (lookup key fortune_pro_monthly) and reused.
import { PRO, proPlan, matchesProPrice, periodEnd, stripe } from "./stripe.ts";
import { employerBilling } from "./employer.ts";

const BASE = Deno.env.get("SUPABASE_URL") || "https://hqgakkcxcyspqhnlnscv.supabase.co";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const SITE = "https://fortunejobsai.com";
const ORIGINS = ["https://fortunejobsai.com", "https://www.fortunejobsai.com"];
const TEST_USERS = "252d4e5d-294b-4c48-8c99-4153f1470dd5"; // the owner's account, for test-mode checkouts

const db = (path: string, init: RequestInit = {}) => fetch(`${BASE}/rest/v1/${path}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(init.headers || {}) }, signal: AbortSignal.timeout(8000) });

async function proPrice(secret: string, plan: typeof PRO) {
  const found = await stripe(secret, "GET", "prices", { lookup_keys: [plan.lookupKey], active: true, limit: 1 });
  if (found.data?.[0]?.id) {
    if (!matchesProPrice(found.data[0], plan)) throw new Error("Unexpected Pro price configuration");
    return found.data[0].id as string;
  }
  // Yearly billing must be provisioned/reviewed explicitly; never create a live annual price on click.
  if (plan.interval === "year") throw new Error("Annual billing is not configured yet");
  const product = await stripe(secret, "POST", "products", { name: PRO.name, description: "50 results per search and 50 AI Coach actions a day." });
  const price = await stripe(secret, "POST", "prices", { product: product.id, unit_amount: PRO.amount, currency: PRO.currency, recurring: { interval: PRO.interval }, lookup_key: PRO.lookupKey, transfer_lookup_key: true });
  return price.id as string;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const cors = { "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST,OPTIONS", Vary: "Origin", "Cache-Control": "no-store" };
  const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (origin && !ORIGINS.includes(origin)) return json({ error: "Origin not allowed" }, 403);
  const secret = Deno.env.get("STRIPE_SECRET_KEY") || "";
  if (!secret) return json({ error: "Subscriptions are not switched on yet." }, 503);
  try {
    const bearer = req.headers.get("Authorization");
    if (!bearer?.startsWith("Bearer ")) return json({ error: "Sign in to subscribe.", status: 401 }, 401);
    const check = await fetch(`${BASE}/auth/v1/user`, { headers: { apikey: KEY, Authorization: bearer }, signal: AbortSignal.timeout(8000) });
    const user = check.ok ? await check.json() : null;
    if (!user?.id) return json({ error: "Sign in to subscribe.", status: 401 }, 401);
    if (!user.email_confirmed_at) return json({ error: "Confirm your email address first." }, 403);
    let body: { action?: string; org?: string; interval?: string } = {};
    try { body = await req.json(); } catch { /* empty */ }
    if (body.action === "employer_checkout" || body.action === "employer_portal") {
      // Employer Plus is bought per company and never uses a test key.
      if (secret.startsWith("sk_test_")) return json({ error: "Employer Plus is launching soon." }, 403);
      const r = await employerBilling(body.action, body.org, { id: user.id, email: user.email }, secret, db);
      return json(r.body, r.status);
    }

    const row = (await (await db(`subscriptions?user_id=eq.${user.id}&select=stripe_customer_id,status,current_period_end`)).json())[0];
    let customer = row?.stripe_customer_id as string | undefined;

    if (body.action === "portal") {
      if (!customer) return json({ error: "You don't have a subscription yet." }, 400);
      const portal = await stripe(secret, "POST", "billing_portal/sessions", { customer, return_url: `${SITE}/profile.html#subscription` });
      return json({ url: portal.url });
    }
    if (body.action !== "checkout" && body.action !== "trial_checkout") return json({ error: "Unknown action" }, 400);
    const trial = body.action === "trial_checkout";
    let plan: typeof PRO;
    try { plan = proPlan(body.interval); } catch { return json({ error: "Choose monthly or yearly billing." }, 400); }
    // With a test key only named testers may start a checkout, so nobody gets Pro with a test card.
    const testers = (Deno.env.get("BILLING_TEST_USERS") || TEST_USERS).split(",").map((x) => x.trim());
    if (secret.startsWith("sk_test_") && !testers.includes(user.id)) return json({ error: "Pro is launching soon." }, 403);
    const accessResponse = await db("rpc/pro_access_for", { method: "POST", body: JSON.stringify({ p_user: user.id }) });
    if (!accessResponse.ok) throw new Error("Plan could not be verified");
    const access = await accessResponse.json();
    if (access.source === "stripe" && ["pro","trial"].includes(access.plan))
      return json({ error: "You already have Pro. Manage it from your profile.", already: true }, 409);
    if (trial && !access.trial_eligible) return json({ error: "A trial is not available for this email or account. You can subscribe without a trial." }, 409);
    // Validate the fixed server-owned price before creating a customer or starting a payment.
    let priceId: string;
    try { priceId = await proPrice(secret, plan); }
    catch { return json({ error: plan.interval === "year" ? "Yearly billing is unavailable right now. Please choose monthly or try again later." : "Monthly billing is unavailable right now. Please try again later." }, 503); }

    // Ask Stripe too, not just our table, so a second tab or a delayed webhook can't create a second
    // subscription. If Stripe already has one, record it and send the person to their profile.
    if (customer) {
      const subs = await stripe(secret, "GET", "subscriptions", { customer, status: "all", limit: 10 });
      const open = (subs.data || []).find((x: Record<string, any>) => ["active", "trialing", "past_due"].includes(x.status));
      if (open) {
        await db("subscriptions", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: user.id, stripe_customer_id: customer, stripe_subscription_id: open.id, status: open.status, trial_end: Number.isFinite(open.trial_end) ? new Date(open.trial_end*1000).toISOString() : null, billing_interval: open.items?.data?.[0]?.price?.recurring?.interval || null, current_period_end: periodEnd(open), cancel_at_period_end: !!open.cancel_at_period_end || Number.isFinite(open.cancel_at), livemode: !!open.livemode, updated_at: new Date().toISOString() }) });
        return json({ error: "You already have Pro. Manage it from your profile.", already: true }, 409);
      }
    }
    if (!customer) {
      const c = await stripe(secret, "POST", "customers", { email: user.email, metadata: { user_id: user.id, site: "fortunejobsai" } }, `pro-customer-${user.id}`);
      customer = c.id;
      const saved = await db("subscriptions", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: user.id, stripe_customer_id: customer, livemode: !!c.livemode, updated_at: new Date().toISOString() }) });
      if (!saved.ok) throw new Error("Could not record customer");
    }
    let reservation: {reservation_id?: string;expires_at?: number} = {};
    if (trial) {
      const r = await db("rpc/reserve_pro_trial", { method: "POST", body: JSON.stringify({p_user:user.id,p_interval:body.interval || 'monthly'}) });
      if (!r.ok) return json({error:"Trial checkout could not be reserved. A checkout may already be open; finish it or wait until it expires before changing plans."},409);
      reservation = await r.json();
      if (!reservation.reservation_id || !Number.isFinite(reservation.expires_at)) throw new Error("Invalid trial reservation");
    }
    const session = await stripe(secret, "POST", "checkout/sessions", {
      mode: "subscription", customer, client_reference_id: user.id,
      line_items: [{ price: priceId, quantity: 1 }],
      payment_method_collection: "always", payment_method_types: ["card"],
      subscription_data: { metadata: { user_id: user.id, site: "fortunejobsai" }, description: "Fortune Jobs AI Pro",
        ...(trial ? {trial_period_days:15,trial_settings:{end_behavior:{missing_payment_method:"cancel"}}} : {}) },
      ...(trial ? {expires_at:reservation.expires_at,custom_text:{submit:{message:`15 days free, then ${plan.interval === 'year' ? '$99/year, billed annually' : '$9.99/month'}. Renews automatically until cancelled. Cancel before the trial ends in your profile under Subscription to avoid the first charge.`}}} : {}),
      success_url: `${SITE}/profile.html?pro=welcome#subscription`, cancel_url: `${SITE}/results.html?pro=cancelled`,
      allow_promotion_codes: false,
    }, trial ? `pro-trial-${reservation.reservation_id}` : undefined);
    return json({ url: session.url });
  } catch {
    return json({ error: "Payments are unavailable right now. Please try again in a minute." }, 503);
  }
});
