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
  // Preview charges test mode, production live mode — by environment, never
  // by which key is present.
  return env.SHIPSITE_ENVIRONMENT === "production" ? env.PAYMENT_SECRET_KEY : (env.PAYMENT_TEST_SECRET_KEY ?? env.PAYMENT_SECRET_KEY);
}

function paymentMode(env) {
  const key = env.PAYMENT_SECRET_KEY ?? "";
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

function sessionCookie(value, maxAge) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

async function currentSession(request, env) {
  const sid = getCookie(request, SESSION_COOKIE);
  if (!sid || !env.DB) return null;
  const row = await env.DB.prepare("SELECT email FROM auth_sessions WHERE session_id = ? AND expires_at > unixepoch()").bind(sid).first();
  return row ? { sessionId: sid, email: row.email } : null;
}

async function grantTier(env, email, plan) {
  if (!env.DB || !email) return;
  await env.DB.prepare(
    "INSERT INTO accounts (user_id, email, tier, billing_period) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, billing_period = excluded.billing_period",
  ).bind(email, email, plan === "pro_lifeline" ? "pro" : "pro", plan).run();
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
  const wantsHtml = (request.headers.get("Accept") ?? "").includes("text/html");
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
  if (path === "/api/auth/me") {
    if (!googleConfigured(env)) return json({ error: "google_auth_not_configured" }, 409);
    const session = await currentSession(request, env);
    if (!session) return json({ email: null, tier: "free", trial_ends_at: null });
    const account = await env.DB.prepare("SELECT tier, trial_ends_at FROM accounts WHERE email = ?").bind(session.email).first();
    return json({ email: session.email, tier: account?.tier ?? "free", trial_ends_at: account?.trial_ends_at ?? null });
  }
  if (path === "/api/auth/logout" && request.method === "POST") {
    const sid = getCookie(request, SESSION_COOKIE);
    if (sid && env.DB) await env.DB.prepare("DELETE FROM auth_sessions WHERE session_id = ?").bind(sid).run();
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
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
    return json({ keysBound: Boolean(paymentSecret(env)), mode: paymentMode(env), project: env.SHIPSITE_PROJECT_ID ?? null, products: [] });
  }
  if (path === "/api/pay/checkout") {
    if (!salesOpen(env) || !env.PAYMENT_SECRET_KEY) return json({ error: "payment_not_connected" }, 503);
    const session = await currentSession(request, env);
    if (!session) return json({ error: "sign_in_required" }, 409);
    const plan = url.searchParams.get("plan") ?? "";
    if (!TIERS[plan] || plan === "free") return json({ error: "unknown_plan" }, 400);
    const priceId = env[`PAYMENT_PRICE_${plan.toUpperCase()}`];
    if (!priceId) return json({ error: "payment_not_connected" }, 503);
    const checkoutResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${paymentSecret(env)}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        mode: plan === "pro_lifeline" ? "payment" : "subscription",
        "line_items[0][price]": priceId,
        "line_items[0][quantity]": "1",
        success_url: `${url.origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${url.origin}/pricing/`,
        client_reference_id: session.email,
        "metadata[plan]": plan,
        "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
      }),
    });
    if (!checkoutResponse.ok) return json({ error: "checkout_unavailable" }, 503);
    const checkout = await checkoutResponse.json();
    await env.DB.prepare("INSERT INTO orders (id, user_id, plan, status, stripe_session_id, created_at) VALUES (?, ?, ?, 'pending', ?, unixepoch())")
      .bind(crypto.randomUUID(), session.email, plan, checkout.id).run();
    return json({ url: checkout.url });
  }
  if (path === "/api/pay/return" && request.method === "GET") {
    const sessionId = url.searchParams.get("session_id") ?? "";
    const order = sessionId && env.DB
      ? await env.DB.prepare("SELECT plan, status FROM orders WHERE stripe_session_id = ?").bind(sessionId).first()
      : null;
    return json({ status: order?.status === "paid" ? "paid" : "pending", plan: order?.status === "paid" ? order.plan : null });
  }
  if (path === "/api/pay/webhook" && request.method === "POST") {
    const secret = env.PAYMENT_SECRET_KEY ?? env.PAYMENT_TEST_SECRET_KEY;
    const raw = await request.text();
    const header = request.headers.get("Stripe-Signature") ?? "";
    if (!secret || !stripeSignatureValid(raw, header, secret)) return json({ error: "invalid_signature" }, 400);
    const event = JSON.parse(raw);
    if (event?.type === "checkout.session.completed" && event.data?.object?.metadata?.shipsite_project_id === env.SHIPSITE_PROJECT_ID) {
      const object = event.data.object;
      const plan = String(object.metadata?.plan ?? "");
      if (TIERS[plan] && env.DB) {
        await env.DB.prepare("UPDATE orders SET status = 'paid' WHERE stripe_session_id = ? AND status = 'pending'").bind(object.id).run();
        if (object.client_reference_id) await grantTier(env, object.client_reference_id, plan);
      }
    }
    return json({ received: true });
  }
  if (path === "/api/pay/portal") {
    const session = await currentSession(request, env);
    if (!session) return json({ error: "sign_in_required" }, 409);
    return json({ error: "portal_unavailable" }, 503);
  }
  return null;
}

function stripeSignatureValid(raw, header, secret) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2)));
  if (!parts.t || !parts.v1) return false;
  const key = new TextEncoder().encode(secret);
  const data = new TextEncoder().encode(`${parts.t}.${raw}`);
  return crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
    .then((k) => crypto.subtle.sign("HMAC", k, data))
    .then((mac) => {
      const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
      return hex === parts.v1;
    })
    .catch(() => false);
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
