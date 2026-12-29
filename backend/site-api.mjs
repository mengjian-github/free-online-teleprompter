// The site's own Worker backend (backend-contract.md): Google sign-in, the
// pay surface (plan/status/checkout/return/webhook/portal), the contact form
// store and the first-party event record. All rows live in this site's D1
// database (binding DB). Nothing here calls a service the plan did not choose.

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}

async function readJson(request) {
  try { return await request.json(); } catch { return {}; }
}

function salesOpen(env) {
  // The pricing contract pauses sales until the site runs on its own domain
  // (lib/site-config.json: publicSalesAllowed false). The Worker turns sales
  // on by var, never by which key it happens to find.
  return String(env.PUBLIC_SALES_ALLOWED ?? "") === "1";
}

function paymentSecret(env) {
  // Preview charges test mode only (never a live/production key); production
  // charges with the live key. Chosen by environment, never by which key is found.
  return env.SHIPSITE_ENVIRONMENT === "production" ? env.PAYMENT_SECRET_KEY : env.PAYMENT_TEST_SECRET_KEY;
}

function paymentMode(env) {
  const key = paymentSecret(env) ?? "";
  return key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" : "test";
}

// --- sessions ---------------------------------------------------------------

const SESSION_COOKIE = "shipsite_session";

function getCookie(request, name) {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(/;\s*/)) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at) === name) return part.slice(at + 1);
  }
  return null;
}

function sessionCookie(value, maxAge, request) {
  const secure = !request || new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function hintCookieClear(request) {
  const secure = !request || new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `shipsite_session_hint=; Path=/; SameSite=Lax; Max-Age=0${secure}`;
}

function sessionCookieClear(request) {
  const secure = !request || new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function wantsJson(request) {
  const requestedWith = (request.headers.get("x-requested-with") ?? "").toLowerCase();
  if (requestedWith === "fetch" || requestedWith === "xmlhttprequest") return true;
  if ((request.headers.get("sec-fetch-mode") ?? "").toLowerCase() === "navigate") return false;
  const accept = request.headers.get("accept") ?? "";
  if (accept.includes("text/html")) return false;
  return true;
}

function sessionExpiryMs(value) {
  if (value === null || value === undefined) return NaN;
  const raw = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    return n < 1e11 ? n * 1000 : n;
  }
  return Date.parse(raw);
}

async function lookupProfile(env, userSub) {
  if (!userSub || !env.DB) return null;
  for (const table of ["shipsite_auth_identities", "shipsite_bridge_identities"]) {
    try {
      const row = await env.DB.prepare(`SELECT profile_json FROM ${table} WHERE user_sub = ?`).bind(userSub).first();
      if (row?.profile_json) {
        const profile = JSON.parse(row.profile_json);
        return { name: profile?.name ?? profile?.given_name ?? "", picture: profile?.picture ?? "" };
      }
    } catch { /* identity table or column not present */ }
  }
  return null;
}

// Reads sessions written by lib/shipsite-auth.mjs into shipsite_sessions
// (token_hash = SHA-256 hex of the shipsite_session cookie), plus existing
// direct-Google sessions in auth_sessions so already-issued sessions stay valid.
async function currentSession(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const tokenHash = await sha256Hex(token);
  try {
    const row = await env.DB.prepare(
      "SELECT id, token_hash, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?",
    ).bind(tokenHash).first();
    if (row) {
      const expiresMs = sessionExpiryMs(row.expires_at);
      if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) return null;
      if (!row.user_email) return null;
      const profile = await lookupProfile(env, row.user_sub);
      const email = String(row.user_email);
      return {
        token, tokenHash, sessionId: token, email,
        userSub: row.user_sub || null,
        name: profile?.name || email,
        picture: profile?.picture || "",
      };
    }
  } catch { /* shipsite_sessions not created yet */ }
  try {
    const legacy = await env.DB.prepare(
      "SELECT session_id, email FROM auth_sessions WHERE session_id = ? AND expires_at > unixepoch()",
    ).bind(token).first();
    if (legacy?.email) {
      return {
        token, tokenHash, sessionId: legacy.session_id, email: String(legacy.email),
        userSub: null, name: String(legacy.email), picture: "",
      };
    }
  } catch { /* auth_sessions missing */ }
  return null;
}

async function entitlementFor(env, email, userSub) {
  let plan = "free";
  let subscription = false;
  if (!env.DB || (!email && !userSub)) return { plan, subscription };
  try {
    const row = userSub
      ? await env.DB.prepare("SELECT tier, billing_period, status FROM accounts WHERE user_id = ? OR user_id = ? OR email = ?").bind(userSub, email, email).first()
      : await env.DB.prepare("SELECT tier, billing_period, status FROM accounts WHERE user_id = ? OR email = ?").bind(email, email).first();
    if (row?.tier && row.tier !== "free" && row.status !== "refunded" && row.status !== "canceled") {
      plan = String(row.tier);
      subscription = row.billing_period !== "pro_lifeline" && row.billing_period !== "lifetime" && row.billing_period !== "payment";
    }
  } catch { /* accounts table not created yet */ }
  if (plan === "free") {
    for (const id of [userSub, email].filter(Boolean)) {
      try {
        const row = await env.DB.prepare("SELECT plan, status FROM shipsite_plans WHERE user_id = ?").bind(id).first();
        if (row?.plan && row.plan !== "free" && (row.status === "active" || row.status === "trialing" || !row.status)) {
          plan = String(row.plan) === "pro_monthly" || String(row.plan) === "pro_yearly" || String(row.plan) === "pro_lifeline" ? "pro" : String(row.plan);
          subscription = row.status !== "canceled" && String(row.plan) !== "pro_lifeline" && String(row.plan) !== "lifetime";
          break;
        }
      } catch { break; }
    }
  }
  return { plan, subscription };
}

async function grantTier(env, email, plan, userSub = null) {
  if (!env.DB || (!email && !userSub)) return;
  const statements = [];
  if (email) {
    statements.push(env.DB.prepare(
      "INSERT INTO accounts (user_id, email, tier, billing_period) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, billing_period = excluded.billing_period",
    ).bind(email, email, "pro", plan));
  }
  await env.DB.batch(statements);
}

// --- Google sign-in -----------------------------------------------------------

function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

const OAUTH_STATE_COOKIE = "shipsite_oauth_state";
const OAUTH_PROOF_COOKIE = "shipsite_oauth_proof";
const OAUTH_STATE_MAX_AGE = 600;

// The browser proof that a state belongs to the browser that started it. It
// stays on the browser (HttpOnly) and only its hash is stored, so a stolen
// state row is useless without the cookie.
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function secureCookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function nextPathFrom(value) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

async function authRoutes(request, env, url) {
  const path = url.pathname;
  const wantsHtml = (request.headers.get("Accept") ?? "").includes("text/html")
    || (request.headers.get("sec-fetch-mode") ?? "").toLowerCase() === "navigate";
  const origin = url.origin;

  if (path === "/api/auth/config" && request.method === "GET") {
    return json({ sign_in_ready: googleConfigured(env), auth_methods: ["google"] });
  }
  if (path === "/api/auth/google/start") {
    if (!googleConfigured(env)) {
      if (wantsHtml) return Response.redirect(`${origin}/?sign_in=google_auth_not_configured`, 302);
      return json({ error: "google_auth_not_configured" }, 409);
    }
    const state = crypto.randomUUID();
    const proof = crypto.randomUUID();
    const proofHash = await sha256Hex(proof);
    const next = nextPathFrom(url.searchParams.get("next"));
    // One row per attempt: a later start inserts its own row and never
    // overwrites an attempt that is still in flight. (No DB, no sign-in.)
    if (env.DB) {
      await env.DB.batch([
        env.DB.prepare("INSERT INTO auth_oauth_attempts (attempt_id, state, next_path, proof_hash, expires_at) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), state, next, proofHash, Math.floor(Date.now() / 1000) + OAUTH_STATE_MAX_AGE),
        env.DB.prepare("DELETE FROM auth_oauth_attempts WHERE expires_at IS NOT NULL AND expires_at < unixepoch()"),
      ]);
    }
    const headers = new Headers({
      Location: "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: `${origin}/api/auth/google/callback`,
        response_type: "code",
        scope: "openid email profile",
        state,
      }),
      // Two cookies per attempt: the state (readable to match the callback)
      // and its proof (HttpOnly, only the hash is stored server-side).
      "Set-Cookie": [
        secureCookie(OAUTH_STATE_COOKIE, state, OAUTH_STATE_MAX_AGE),
        secureCookie(OAUTH_PROOF_COOKIE, proof, OAUTH_STATE_MAX_AGE),
      ].join(", "),
    });
    return new Response(null, { status: 302, headers });
  }
  if (path === "/api/auth/google/callback") {
    if (!googleConfigured(env)) return json({ error: "google_auth_not_configured" }, 409);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const proof = getCookie(request, OAUTH_PROOF_COOKIE);
    if (!code || !state || state !== getCookie(request, OAUTH_STATE_COOKIE) || !proof) {
      return Response.redirect(`${origin}/?sign_in=google_auth_failed`, 302);
    }
    let nextPath = "/";
    if (env.DB) {
      // Consume the attempt atomically before the token exchange: the update
      // succeeds for exactly one callback, so a replay or a second tab loses.
      const proofHash = await sha256Hex(proof);
      const consumed = await env.DB
        .prepare("UPDATE auth_oauth_attempts SET used = 1 WHERE state = ? AND proof_hash = ? AND used = 0 AND expires_at > unixepoch()")
        .bind(state, proofHash)
        .run();
      if (!consumed?.meta?.changes) {
        return Response.redirect(`${origin}/?sign_in=google_auth_failed`, 302);
      }
      const attempt = await env.DB
        .prepare("SELECT next_path FROM auth_oauth_attempts WHERE state = ?")
        .bind(state)
        .first();
      nextPath = nextPathFrom(attempt?.next_path);
      // Consume before exchange; a failed exchange must not leave a usable
      // attempt behind either — the row is already marked used.
    }
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) return Response.redirect(`${origin}/?sign_in=google_auth_failed`, 302);
    const token = await tokenResponse.json();
    const claims = JSON.parse(atob(token.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    const email = String(claims.email ?? "");
    const sessionId = crypto.randomUUID();
    const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
    await env.DB.batch([
      env.DB.prepare("INSERT INTO auth_sessions (session_id, email, created_at, expires_at) VALUES (?, ?, unixepoch(), ?)").bind(sessionId, email, expiresAt),
      env.DB.prepare("INSERT INTO accounts (user_id, email, tier) VALUES (?, ?, 'free') ON CONFLICT(user_id) DO NOTHING").bind(email, email),
    ]);
    // The plan is the one stored with this attempt — both callback orders
    // (state matched in the query, or the cookie) return to the same place.
    const next = nextPath;
    return new Response(null, { status: 302, headers: { Location: `${origin}${next}`, "Set-Cookie": sessionCookie(sessionId, 60 * 60 * 24 * 30) } });
  }
  if (path === "/api/auth/me" && (request.method === "GET" || request.method === "HEAD")) {
    const session = await currentSession(request, env);
    if (!session) return json({ signedIn: false }, 401);
    const { plan, subscription } = await entitlementFor(env, session.email, session.userSub);
    return json({
      signedIn: true,
      user: { email: session.email, name: session.name ?? session.email, picture: session.picture ?? "" },
      plan,
      subscription,
    });
  }
  if (path === "/api/auth/logout" && (request.method === "POST" || request.method === "GET")) {
    const token = getCookie(request, SESSION_COOKIE);
    if (token && env.DB) {
      const tokenHash = await sha256Hex(token);
      try { await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(tokenHash).run(); } catch { /* table absent */ }
      try { await env.DB.prepare("DELETE FROM auth_sessions WHERE session_id = ?").bind(token).run(); } catch { /* table absent */ }
    }
    const headers = new Headers();
    headers.append("Set-Cookie", sessionCookieClear(request));
    headers.append("Set-Cookie", hintCookieClear(request));
    if (wantsJson(request)) {
      headers.set("Content-Type", "application/json; charset=utf-8");
      headers.set("Cache-Control", "no-store");
      return new Response(JSON.stringify({ ok: true, signedIn: false }), { status: 200, headers });
    }
    headers.set("Location", "/");
    headers.set("Cache-Control", "no-store");
    return new Response(null, { status: 303, headers });
  }
  return null;
}

// --- pay ----------------------------------------------------------------------

// Tier limits the pricing contract states (contract_version monetization/1.3).
const TIERS = {
  free: { price_usd: 0, script_slots: 1 },
  pro_monthly: { price_usd: 10, script_slots: 100, preset_slots: 30 },
  pro_yearly: { price_usd: 59.99, script_slots: 100, preset_slots: 30 },
  pro_lifeline: { price_usd: 159.99, script_slots: 100, preset_slots: 30 },
};
const TRIAL_DAYS = 7;

async function payRoutes(request, env, url) {
  const path = url.pathname;

  if (path === "/api/pay/plan" && request.method === "GET") {
    return json({
      tiers: TIERS,
      trial_days: TRIAL_DAYS,
      checkout_available: salesOpen(env) && Boolean(paymentSecret(env)),
    });
  }
  if (path === "/api/pay/status" && request.method === "GET") {
    const products = ["pro_monthly", "pro_yearly", "pro_lifeline"]
      .map((tier) => ({ tier, price_id: priceIdFor(env, tier) ?? null }))
      .filter((p) => p.price_id);
    return json({ keysBound: Boolean(paymentSecret(env)), mode: paymentMode(env), project: env.SHIPSITE_PROJECT_ID ?? null, products });
  }
  if (path === "/api/pay/checkout") {
    return createCheckoutSession(request, env, url);
  }
  if (path === "/api/pay/return" && request.method === "GET") {
    const sessionId = url.searchParams.get("session_id") ?? "";
    const order = sessionId && env.DB
      ? await env.DB.prepare("SELECT plan, status FROM orders WHERE stripe_session_id = ?").bind(sessionId).first()
      : null;
    return json({ status: order?.status === "paid" ? "paid" : "pending", plan: order?.status === "paid" ? order.plan : null });
  }
  if (path === "/api/pay/webhook" && request.method === "POST") {
    const raw = await request.text();
    const header = request.headers.get("Stripe-Signature") ?? "";
    const parts = Object.fromEntries(String(header).split(",").map((p) => p.split("=", 2)));
    const signatureWellFormed = Boolean(parts.t && parts.v1);
    if (!signatureWellFormed) return json({ error: "invalid_signature" }, 400);
    const secret = env.STRIPE_WEBHOOK_SECRET;
    if (!secret || !(await stripeSignatureValid(raw, header, secret))) return json({ error: "invalid_signature" }, 400);
    let event = null;
    try { event = JSON.parse(raw); } catch { return json({ error: "invalid_payload" }, 400); }
    let result = false;
    try { result = await fulfillStripeEvent(event, env); } catch (error) {
      console.error("fulfill error", error?.message ?? error);
      result = false;
    }
    if (!result) return json({ error: "fulfillment_unconfirmed" }, 503);
    return json({ received: true });
  }
  if (path === "/api/pay/portal") {
    const session = await currentSession(request, env);
    if (!session) {
      if (!wantsJson(request)) {
        const target = new URL("/", url.origin);
        target.searchParams.set("sign_in", "required");
        target.searchParams.set("next", "/api/pay/portal");
        return new Response(null, { status: 302, headers: { Location: target.pathname + "?" + target.searchParams.toString() } });
      }
      return json({ error: "sign_in_required" }, 401);
    }
    return json({ error: "portal_unavailable" }, 503);
  }
  return null;
}

function timingSafeEqual(a, b) {
  const left = String(a);
  const right = String(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

async function stripeSignatureValid(raw, header, secret) {
  const parts = Object.fromEntries(String(header).split(",").map((p) => p.split("=", 2)));
  if (!parts.t || !parts.v1 || !secret) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(parts.t)) > 300) return false;
  const key = new TextEncoder().encode(secret);
  const data = new TextEncoder().encode(`${parts.t}.${raw}`);
  try {
    const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = await crypto.subtle.sign("HMAC", k, data);
    const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
    return timingSafeEqual(hex, parts.v1);
  } catch {
    return false;
  }
}

// --- checkout + shared Stripe fulfillment -------------------------------------

const PLAN_INTERVALS = {
  pro_monthly: ["month", "monthly"],
  pro_yearly: ["year", "yearly", "annual"],
  pro_lifeline: ["lifetime", "once", "payment", "one_time"],
};

function expectedInterval(plan) {
  return plan === "pro_monthly" ? "month" : plan === "pro_yearly" ? "year" : "lifetime";
}

function priceIdFor(env, plan) {
  const key = plan.toUpperCase();
  if (env.SHIPSITE_ENVIRONMENT === "production") return env[`PAYMENT_PRICE_${key}`] ?? env[`STRIPE_PRICE_${key}`];
  return env[`PAYMENT_TEST_PRICE_${key}`] ?? env[`STRIPE_TEST_PRICE_${key}`] ?? env[`PAYMENT_PRICE_${key}`];
}

// Exported for a local offline harness (injected fetchImpl, no network).
export async function createCheckoutSession(request, env, url = new URL(request.url), deps = {}) {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const secret = paymentSecret(env);
  const browserNav = !wantsJson(request);
  const goto = (location) => new Response(null, { status: 303, headers: { Location: location } });
  if (!salesOpen(env) || !secret) return browserNav ? goto("/pricing/?checkout=unavailable") : json({ error: "payment_not_connected" }, 503);
  const session = await currentSession(request, env);
  if (!session) {
    if (browserNav) {
      const back = url.pathname === "/pricing/" || url.pathname === "/pricing" ? "/pricing/" : "/";
      const target = new URL("/", url.origin);
      target.searchParams.set("sign_in", "required");
      if (back !== "/") target.searchParams.set("next", back);
      return goto(target.pathname + "?" + target.searchParams.toString());
    }
    return json({ error: "sign_in_required" }, 409);
  }

  let body = {};
  if (request.method === "POST") {
    try { body = await request.clone().json(); } catch { body = {}; }
  }
  const PLAN_ALIASES = { pro: "pro_monthly", "pro-monthly": "pro_monthly", pro_annual: "pro_yearly", "pro-annual": "pro_yearly", "pro-yearly": "pro_yearly", "pro-lifetime": "pro_lifeline", pro_lifetime: "pro_lifeline", lifetime: "pro_lifeline" };
  const rawPlan = String(url.searchParams.get("plan") ?? body.plan ?? body.tier ?? "");
  const plan = TIERS[rawPlan] ? rawPlan : PLAN_ALIASES[rawPlan.toLowerCase()] ?? rawPlan;
  if (!TIERS[plan] || plan === "free") return browserNav ? goto("/pricing/?checkout=unavailable") : json({ error: "unknown_plan" }, 400);
  const periodParam = url.searchParams.get("period") ?? url.searchParams.get("interval") ?? body.period ?? body.interval ?? "";
  if (periodParam && !PLAN_INTERVALS[plan].includes(String(periodParam).toLowerCase())) {
    return json({ error: "wrong_interval" }, 400);
  }
  const priceId = priceIdFor(env, plan);
  if (!priceId) return json({ error: "missing_price" }, 400);

  const orderId = crypto.randomUUID();
  const projectId = String(env.SHIPSITE_PROJECT_ID ?? "");
  const interval = expectedInterval(plan);
  const livemode = env.SHIPSITE_ENVIRONMENT === "production" ? 1 : 0;
  const mode = plan === "pro_lifeline" ? "payment" : "subscription";
  await ensurePayTables(env);
  // Persist the opaque order before calling the provider / redirecting the buyer.
  await env.DB.prepare(
    "INSERT INTO orders (id, user_id, email, user_sub, plan, billing_period, status, stripe_session_id, amount, currency, livemode, project_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', '', ?, 'usd', ?, ?, ?, ?)",
  ).bind(orderId, session.userSub || session.email, session.email, session.userSub, plan, interval, TIERS[plan].price_usd, livemode, projectId, Math.floor(Date.now() / 1000), Math.floor(Date.now() / 1000)).run();

  const params = new URLSearchParams({
    mode,
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    success_url: `${url.origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${url.origin}/pricing/`,
    client_reference_id: session.email,
    "metadata[plan]": plan,
    "metadata[shipsite_project_id]": projectId,
    "metadata[order_id]": orderId,
    "metadata[shipsite_tier_id]": plan,
    "payment_intent_data[metadata][plan]": plan,
    "payment_intent_data[metadata][shipsite_project_id]": projectId,
    "payment_intent_data[metadata][order_id]": orderId,
    "payment_intent_data[metadata][shipsite_tier_id]": plan,
  });
  if (mode === "subscription") {
    // The 7-day trial is a first-time-customer offer (pricing.md): skip it when
    // this buyer already has a settled order on record.
    let firstTime = true;
    try {
      const prior = await env.DB.prepare(
        "SELECT id FROM orders WHERE (email = ? OR user_sub = ?) AND status IN ('paid', 'active') LIMIT 1",
      ).bind(session.email ?? "", session.userSub ?? "").first();
      firstTime = !prior;
    } catch { /* orders table not readable yet: treat as first purchase */ }
    // Only the Pro monthly plan carries the 7-day trial (pricing.md); the
    // yearly intro is its discounted annual price itself. First-time customers
    // only (skip when this buyer already has a settled order on record).
    if (plan === "pro_monthly" && firstTime && TRIAL_DAYS > 0) params.set("subscription_data[trial_period_days]", String(TRIAL_DAYS));
    params.set("subscription_data[metadata][plan]", plan);
    params.set("subscription_data[metadata][shipsite_project_id]", projectId);
    params.set("subscription_data[metadata][order_id]", orderId);
    params.set("subscription_data[metadata][shipsite_tier_id]", plan);
  }

  let checkoutResponse;
  try {
    checkoutResponse = await fetchImpl("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });
  } catch {
    checkoutResponse = null;
  }
  if (!checkoutResponse || !checkoutResponse.ok) {
    await env.DB.prepare("UPDATE orders SET status = 'failed', updated_at = ? WHERE id = ?").bind(Math.floor(Date.now() / 1000), orderId).run();
    return json({ error: "checkout_unavailable" }, 503);
  }
  const checkout = await checkoutResponse.json();
  await env.DB.prepare("UPDATE orders SET stripe_session_id = ?, updated_at = ? WHERE id = ?")
    .bind(String(checkout.id ?? ""), Math.floor(Date.now() / 1000), orderId).run();
  return json({ url: checkout.url, order_id: orderId });
}

const ensuredDbs = new WeakSet();
async function ensurePayTables(env) {
  if (!env.DB || ensuredDbs.has(env.DB)) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, user_id TEXT, email TEXT, user_sub TEXT, plan TEXT, billing_period TEXT,
      status TEXT NOT NULL DEFAULT 'pending', stripe_session_id TEXT, payment_intent_id TEXT,
      subscription_id TEXT, customer_id TEXT, amount REAL, currency TEXT, livemode INTEGER,
      project_id TEXT, event_id TEXT, created_at INTEGER, updated_at INTEGER)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS accounts (
      user_id TEXT PRIMARY KEY, email TEXT, tier TEXT NOT NULL DEFAULT 'free', billing_period TEXT,
      trial_ends_at INTEGER, stripe_customer_id TEXT, stripe_subscription_id TEXT, status TEXT,
      livemode INTEGER, updated_at INTEGER)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_plans (
      user_id TEXT PRIMARY KEY, plan TEXT NOT NULL DEFAULT 'free', status TEXT, current_period_end TEXT)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_stripe_events (
      event_id TEXT PRIMARY KEY, event_type TEXT, order_id TEXT, created_at INTEGER)`),
  ]);
  ensuredDbs.add(env.DB);
}

function resolvePlanKey(value, mode) {
  if (TIERS[value]) return value;
  if (value === "pro" || value === "pro_lifetime" || value === "lifetime") return value === "pro" ? "pro_monthly" : "pro_lifeline";
  return mode === "payment" ? "pro_lifeline" : "pro_monthly";
}

function periodEndIso(planKey, nowSec = Math.floor(Date.now() / 1000)) {
  if (planKey === "pro_lifeline") return null;
  const seconds = planKey === "pro_yearly" ? 366 * 86400 : 32 * 86400;
  return new Date((nowSec + seconds) * 1000).toISOString();
}

async function applyEntitlementBatch(env, statements, { email, userSub, tier, planKey, customerId, subscriptionId, status, livemode, periodEnd }) {
  const now = Math.floor(Date.now() / 1000);
  const active = status === "active" || status === "trialing";
  const effectiveTier = active ? tier : "free";
  for (const uid of [email, userSub].filter(Boolean)) {
    statements.push(env.DB.prepare(
      "INSERT INTO accounts (user_id, email, tier, billing_period, stripe_customer_id, stripe_subscription_id, status, livemode, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, billing_period = excluded.billing_period, stripe_customer_id = COALESCE(excluded.stripe_customer_id, accounts.stripe_customer_id), stripe_subscription_id = COALESCE(excluded.stripe_subscription_id, accounts.stripe_subscription_id), status = excluded.status, livemode = excluded.livemode, updated_at = excluded.updated_at",
    ).bind(uid, email || null, effectiveTier, active ? planKey : null, customerId || null, subscriptionId || null, status || "active", livemode, now));
  }
  if (env.DB.prepare) {
    for (const uid of [userSub, email].filter(Boolean)) {
      statements.push(env.DB.prepare(
        "INSERT INTO shipsite_plans (user_id, plan, status, current_period_end) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, status = excluded.status, current_period_end = excluded.current_period_end",
      ).bind(uid, effectiveTier, active ? status || "active" : "canceled", periodEnd ?? null));
    }
  }
}

// Shared by /api/pay/webhook (signature verified by caller) and the platform
// relay (verified by handleShipsiteRelay). Never checks Stripe-Signature or
// OWNER_RELAY_SECRET itself. Returns { received: true } only after the D1 batch
// commits; returns false (or throws) on failure so neither caller acks early.
export async function fulfillStripeEvent(event, env) {
  if (!event || typeof event.id !== "string" || !event.id || typeof event.type !== "string" || !env?.DB) {
    return false;
  }
  await ensurePayTables(env);

  const already = await env.DB.prepare("SELECT event_id FROM shipsite_stripe_events WHERE event_id = ?").bind(event.id).first();
  if (already) return { received: true };

  const now = Math.floor(Date.now() / 1000);
  const eventLivemode = event.livemode === true ? 1 : event.livemode === false ? 0 : (env.SHIPSITE_ENVIRONMENT === "production" ? 1 : 0);
  const type = event.type;
  const obj = event.data?.object ?? {};

  if (type === "checkout.session.completed") {
    const meta = obj.metadata ?? {};
    const orderIdMeta = typeof meta.order_id === "string" ? meta.order_id : "";
    let order = null;
    if (orderIdMeta) order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderIdMeta).first();
    if (!order && obj.id) order = await env.DB.prepare("SELECT * FROM orders WHERE stripe_session_id = ?").bind(obj.id).first();

    // Conflicting project metadata or unrelated notifications: acknowledge with no side effects.
    if (meta.shipsite_project_id && env.SHIPSITE_PROJECT_ID && meta.shipsite_project_id !== env.SHIPSITE_PROJECT_ID) {
      return { received: true };
    }
    if (order?.project_id && env.SHIPSITE_PROJECT_ID && order.project_id !== env.SHIPSITE_PROJECT_ID) {
      return { received: true };
    }
    const expectedLive = env.SHIPSITE_ENVIRONMENT === "production" ? 1 : 0;
    if (eventLivemode !== expectedLive || (order && order.livemode !== null && Number(order.livemode) !== eventLivemode)) {
      return { received: true };
    }
    const paymentStatus = obj.payment_status ?? "paid";
    if (paymentStatus !== "paid" && paymentStatus !== "no_payment_required") {
      return { received: true };
    }

    const currency = String(obj.currency ?? "usd").toLowerCase();
    if (currency !== "usd") return false;
    const amountUsd = typeof obj.amount_total === "number" ? obj.amount_total / 100 : (order?.amount ?? TIERS.pro_monthly.price_usd);
    const planKey = resolvePlanKey(meta.shipsite_tier_id || meta.plan || order?.plan, obj.mode);
    const email = String(order?.email || obj.customer_details?.email || obj.customer_email || (typeof obj.client_reference_id === "string" && obj.client_reference_id.includes("@") ? obj.client_reference_id : "") || "").trim();
    const userSub = order?.user_sub || (order?.user_id && !String(order.user_id).includes("@") ? order.user_id : null) || null;
    if (!email && !userSub) return false;

    const effectiveOrderId = order?.id || orderIdMeta || String(obj.id);
    const periodEnd = periodEndIso(planKey, now);
    const stmts = [
      env.DB.prepare("INSERT INTO shipsite_stripe_events (event_id, event_type, order_id, created_at) VALUES (?, ?, ?, ?)")
        .bind(event.id, type, effectiveOrderId, now),
    ];
    if (order) {
      stmts.push(env.DB.prepare(
        "UPDATE orders SET status = 'paid', stripe_session_id = COALESCE(NULLIF(?, ''), stripe_session_id), payment_intent_id = ?, subscription_id = ?, customer_id = ?, amount = ?, currency = ?, livemode = ?, event_id = ?, updated_at = ? WHERE id = ?",
      ).bind(String(obj.id ?? ""), obj.payment_intent ? String(obj.payment_intent) : null, obj.subscription ? String(obj.subscription) : null, obj.customer ? String(obj.customer) : null, amountUsd, currency, eventLivemode, event.id, now, order.id));
    } else {
      stmts.push(env.DB.prepare(
        "INSERT INTO orders (id, user_id, email, user_sub, plan, billing_period, status, stripe_session_id, payment_intent_id, subscription_id, customer_id, amount, currency, livemode, project_id, event_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(effectiveOrderId, userSub || email, email || null, userSub, planKey, expectedInterval(planKey), String(obj.id ?? ""), obj.payment_intent ? String(obj.payment_intent) : null, obj.subscription ? String(obj.subscription) : null, obj.customer ? String(obj.customer) : null, amountUsd, currency, eventLivemode, env.SHIPSITE_PROJECT_ID ?? null, event.id, now, now));
    }
    await applyEntitlementBatch(env, stmts, {
      email, userSub, tier: "pro", planKey, customerId: obj.customer ? String(obj.customer) : null,
      subscriptionId: obj.subscription ? String(obj.subscription) : null, status: "active", livemode: eventLivemode, periodEnd,
    });
    try {
      await env.DB.batch(stmts);
    } catch (error) {
      // A concurrent delivery with the same Stripe event id may have committed; verify.
      const seen = await env.DB.prepare("SELECT event_id FROM shipsite_stripe_events WHERE event_id = ?").bind(event.id).first().catch(() => null);
      if (!seen) {
        console.error("fulfillment batch failed", error?.message ?? error);
        return false;
      }
    }
    return { received: true };
  }

  if (type === "customer.subscription.created" || type === "customer.subscription.updated" || type === "customer.subscription.deleted") {
    const customerId = obj.customer ? String(obj.customer) : "";
    const subId = obj.id ? String(obj.id) : "";
    if (!customerId && !subId) return { received: true };
    let account = null;
    if (subId) account = await env.DB.prepare("SELECT * FROM accounts WHERE stripe_subscription_id = ?").bind(subId).first();
    if (!account && customerId) account = await env.DB.prepare("SELECT * FROM accounts WHERE stripe_customer_id = ?").bind(customerId).first();
    if (!account) return { received: true };
    const status = type === "customer.subscription.deleted" ? "canceled" : String(obj.status ?? "active");
    const active = status === "active" || status === "trialing";
    const stmts = [env.DB.prepare("INSERT INTO shipsite_stripe_events (event_id, event_type, order_id, created_at) VALUES (?, ?, ?, ?)").bind(event.id, type, null, now)];
    await applyEntitlementBatch(env, stmts, {
      email: account.email || (String(account.user_id).includes("@") ? account.user_id : null),
      userSub: !String(account.user_id).includes("@") ? account.user_id : null,
      tier: "pro", planKey: account.billing_period || "pro_monthly",
      customerId, subscriptionId: subId, status: active ? status : "canceled",
      livemode: eventLivemode, periodEnd: active ? account.period_end || null : null,
    });
    try { await env.DB.batch(stmts); } catch { return false; }
    return { received: true };
  }

  if (type === "charge.refunded" || type === "refund.created" || type === "refund.updated") {
    const refundId = type === "charge.refunded" ? (obj.refunds?.data?.[0]?.id || `${obj.id}:${obj.amount_refunded ?? ""}`) : String(obj.id ?? "");
    const pi = type === "charge.refunded" ? (obj.payment_intent ? String(obj.payment_intent) : "") : (obj.payment_intent ? String(obj.payment_intent) : "");
    let order = null;
    if (pi) order = await env.DB.prepare("SELECT * FROM orders WHERE payment_intent_id = ?").bind(pi).first();
    if (!order && type === "refund.created" && obj.metadata?.order_id) {
      order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(obj.metadata.order_id).first();
    }
    if (!order) return { received: true }; // unrelated refund: ack without side effects
    if (type !== "charge.refunded" && obj.status && obj.status !== "succeeded") return { received: true };
    const stmts = [env.DB.prepare("INSERT INTO shipsite_stripe_events (event_id, event_type, order_id, created_at) VALUES (?, ?, ?, ?)").bind(event.id, type, order.id, now)];
    stmts.push(env.DB.prepare("UPDATE orders SET status = 'refunded', updated_at = ? WHERE id = ?").bind(now, order.id));
    await applyEntitlementBatch(env, stmts, {
      email: order.email || (String(order.user_id || "").includes("@") ? order.user_id : null),
      userSub: order.user_sub || null, tier: "free", planKey: order.plan || "pro_monthly",
      customerId: order.customer_id || null, subscriptionId: order.subscription_id || null,
      status: "refunded", livemode: Number(order.livemode ?? eventLivemode), periodEnd: null,
    });
    try { await env.DB.batch(stmts); } catch (error) {
      const seen = await env.DB.prepare("SELECT event_id FROM shipsite_stripe_events WHERE event_id = ?").bind(event.id).first().catch(() => null);
      if (!seen) {
        console.error("refund batch failed", refundId, error?.message ?? error);
        return false;
      }
    }
    return { received: true };
  }

  return { received: true };
}

// --- contact + events ---------------------------------------------------------

async function contactAndEventRoutes(request, env, url) {
  const path = url.pathname;
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";

  if (path === "/api/_site/contact" && request.method === "POST") {
    const body = await readJson(request);
    const email = String(body.email ?? "").trim();
    const message = String(body.message ?? "").trim();
    if (!message || message.length > 20000) return json({ error: "invalid_message" }, 400);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "invalid_email" }, 400);
    if (env.DB) {
      const recent = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE payload LIKE ? AND created_at > datetime('now', '-10 minutes')",
      ).bind(`%"ip":"${ip}"%`).first();
      if ((recent?.n ?? 0) >= 5) return json({ error: "rate_limited" }, 429);
      await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload) VALUES (?, ?, ?)")
        .bind(crypto.randomUUID(), url.pathname, JSON.stringify({ email, message, ip })).run();
    }
    return json({ ok: true });
  }

  if (path === "/api/_site/events" && request.method === "POST") {
    const body = await readJson(request);
    const name = String(body.name ?? "").slice(0, 80);
    if (!name) return json({ error: "invalid_event" }, 400);
    if (env.DB) {
      const props = { ...(typeof body.props === "object" && body.props ? body.props : {}) };
      // Aggregate mode keeps no sid and no attempt_id (owner-accounts.md).
      delete props.sid;
      delete props.attempt_id;
      await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props) VALUES (?, ?, ?, ?)")
        .bind(crypto.randomUUID(), name, String(body.path ?? "/").slice(0, 300), JSON.stringify(props)).run();
    }
    return json({ ok: true });
  }

  if (path === "/api/conversion-proof" && request.method === "GET") {
    // No moderated public testimonial evidence exists yet, so the proof
    // endpoint returns none and the page hides the block (empty evidence is
    // never shown).
    return json({ testimonials: [] }, 200, { "Cache-Control": "no-store" });
  }

  return null;
}

// A visitor opens a backend address expecting a page or a file, never raw
// JSON or a bare error line (done-criteria): every unhandled /api/ path
// answers the site's own 404 page with status 404, so a mistyped API link
// lands on the same page a mistyped page path does.
const API_NOT_FOUND_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found — Free Online Teleprompter</title><style>body{margin:0;background:#0e1116;color:#e7ebf2;font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}.wrap{max-width:44rem;margin:0 auto;padding:4rem 1.5rem}h1{font-size:clamp(1.75rem,4vw,2.5rem);line-height:1.15;margin:0 0 .75rem;letter-spacing:-.02em}p{margin:0 0 1.5rem;color:#aab4c4}a{color:#7cc4ff}</style></head><body><main class="wrap"><h1>That address is not a page</h1><p>The link you followed points at a service address rather than a page of this site. <a href="/">Return to the free online teleprompter</a> and try again from there.</p></main></body></html>`;

export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
  try {
    const handled =
      (await authRoutes(request, env, url)) ??
      (await payRoutes(request, env, url)) ??
      (await contactAndEventRoutes(request, env, url));
    if (handled) return handled;
    return apiNotFoundPage();
  } catch (error) {
    console.error(`api-error:${url.pathname}: ${error?.message ?? error}`);
    return json({ error: "server_error" }, 500);
  }
}

// A visitor opens a backend address expecting a page or a file, never raw
// JSON or a bare error line (done-criteria): every unhandled /api/ path
// answers the site's own 404 page with status 404, so a mistyped API link
// lands on the same page a mistyped page path does.
function apiNotFoundPage() {
  return new Response(API_NOT_FOUND_HTML, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
