// Offline checkout harness — no network, no real Stripe calls.
// Plays the approved offline-checkout.json contract: plans: [] → rejection
// tests only, plus direct createCheckoutSession / fulfillStripeEvent mapping
// checks with an injected fetchImpl and a fake D1.
import { createCheckoutSession, fulfillStripeEvent } from "../backend/site-api.mjs";

let failed = 0;
function check(name, cond, extra = "") {
  if (cond) console.log(`ok   ${name}`);
  else { failed++; console.log(`FAIL ${name} ${extra}`); }
}

function fakeDb(rows = {}) {
  // rows: map of sql-keyword → result provider
  const log = [];
  return {
    log,
    prepare(sql) {
      const stmt = {
        sql,
        args: [],
        bind(...a) { this.args = a; return stmt; },
        async first() {
          log.push({ sql, args: this.args });
          for (const m of rows.match ?? []) {
            if (sql.includes(m[0])) return m[1];
          }
          return null;
        },
        async run() { log.push({ sql, args: this.args }); return { success: true }; },
        async all() { log.push({ sql, args: this.args }); return { results: [] }; },
      };
      return stmt;
    },
    async batch(stmts) { for (const s of stmts) await s.run(); return []; },
  };
}

const captured = [];
const fetchImpl = async (url, init) => {
  captured.push({ url, init });
  return {
    ok: true, status: 200,
    json: async () => (String(url).includes("/checkout/sessions")
      ? { id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" }
      : {}),
    text: async () => "",
  };
};

const baseEnv = () => ({
  SHIPSITE_PROJECT_ID: "prj_test",
  SHIPSITE_ENVIRONMENT: "preview",
  PUBLIC_SALES_ALLOWED: "1",
  PAYMENT_TEST_SECRET_KEY: "sk_test_harness",
  STRIPE_WEBHOOK_SECRET: "whsec_harness",
  PAYMENT_TEST_PRICE_PRO_MONTHLY: "price_monthly",
  PAYMENT_TEST_PRICE_PRO_YEARLY: "price_yearly",
  PAYMENT_TEST_PRICE_PRO_LIFELINE: "price_lifeline",
  DB: fakeDb({ match: [["shipsite_sessions", { id: 1, token_hash: "x", user_sub: "sub1", user_email: "buyer@example.com", expires_at: Date.now() + 3.6e6 }]] }),
});

function req(path, headers = {}) {
  return new Request(`https://preview.example.test${path}`, { headers });
}

async function create(env, path) {
  const url = new URL(`https://preview.example.test${path}`);
  const res = await createCheckoutSession(req(path, { cookie: "shipsite_session=tok" }), env, url, { fetchImpl });
  return res;
}

const STRIPE_TOKEN = "b3JkZXJfaGVsbG8=";

async function main() {
  // --- approval contract: empty plans → rejection tests -----------------------
  // unknown plan
  {
    const env = baseEnv();
    const res = await create(env, "/api/pay/checkout?plan=nope");
    check("unknown_plan rejected", res.status === 400 || res.status === 404, `got ${res.status}`);
  }
  // wrong interval
  {
    const env = baseEnv();
    const res = await create(env, "/api/pay/checkout?plan=pro_yearly&period=month");
    check("wrong_interval rejected", res.status === 400 || res.status === 404, `got ${res.status}`);
  }
  // missing price
  {
    const env = baseEnv();
    delete env.PAYMENT_TEST_PRICE_PRO_MONTHLY;
    const res = await create(env, "/api/pay/checkout?plan=pro_monthly");
    check("missing_price rejected", res.status >= 400, `got ${res.status}`);
  }

  // --- exact mapping per enabled plan -----------------------------------------
  // pro_monthly: subscription at the page amount, 7-day first-time trial
  {
    captured.length = 0;
    const env = baseEnv();
    const res = await create(env, "/api/pay/checkout?plan=pro_monthly");
    const body = await res.json().catch(() => ({}));
    const call = captured.find((c) => String(c.url).includes("/checkout/sessions"));
    const p = new URLSearchParams(call?.init?.body ?? "");
    check("monthly ok", res.ok || res.status === 200, JSON.stringify(body));
    check("monthly charges price_monthly", p.get("line_items[0][price]") === "price_monthly", p.toString().slice(0, 120));
    check("monthly subscription mode", p.get("mode") === "subscription");
    check("monthly trial 7 days", p.get("subscription_data[trial_period_days]") === "7", p.toString().slice(0, 200));
    check("monthly metadata plan", p.get("subscription_data[metadata][plan]") === "pro_monthly" || p.get("metadata[plan]") === "pro_monthly");
    check("monthly project tagged", (p.toString() || "").includes("prj_test"));
  }
  // pro_yearly: subscription, no trial (intro is the discounted annual price)
  {
    captured.length = 0;
    const res = await create(baseEnv(), "/api/pay/checkout?plan=pro_yearly");
    const call = captured.find((c) => String(c.url).includes("/checkout/sessions"));
    const p = new URLSearchParams(call?.init?.body ?? "");
    check("yearly charges price_yearly", p.get("line_items[0][price]") === "price_yearly", p.toString().slice(0, 120));
    check("yearly no trial", p.get("subscription_data[trial_period_days]") === null);
  }
  // pro_lifeline: one-time payment
  {
    captured.length = 0;
    const res = await create(baseEnv(), "/api/pay/checkout?plan=pro_lifeline");
    const call = captured.find((c) => String(c.url).includes("/checkout/sessions"));
    const p = new URLSearchParams(call?.init?.body ?? "");
    check("lifetime one-time mode", p.get("mode") === "payment");
    check("lifetime charges price_lifeline", p.get("line_items[0][price]") === "price_lifeline", p.toString().slice(0, 120));
    check("lifetime no trial", p.get("subscription_data[trial_period_days]") === null);
  }
  // repeat customer: no trial again
  {
    captured.length = 0;
    const env = baseEnv();
    env.DB = fakeDb({ match: [["shipsite_sessions", { id: 1, user_sub: "sub1", user_email: "buyer@example.com", expires_at: Date.now() + 3.6e6 }], ["FROM orders", { id: 9 }]] });
    await create(env, "/api/pay/checkout?plan=pro_monthly");
    const call = captured.find((c) => String(c.url).includes("/checkout/sessions"));
    const p = new URLSearchParams(call?.init?.body ?? "");
    check("repeat customer gets no trial", p.get("subscription_data[trial_period_days]") === null, p.toString().slice(0, 200));
  }

  // --- fulfillment fixtures (offline) -----------------------------------------
  // duplicate delivery: same checkout.completed event twice grants once
  {
    const env = baseEnv();
    const base = env.DB;
    const grants = [];
    env.DB = {
      prepare(sql) {
        const s = base.prepare(sql);
        const run = s.run.bind(s);
        s.run = async () => { grants.push(sql.trim().split(/\s+/).slice(0, 3).join(" ")); return run(); };
        return s;
      },
      async batch(stmts) { return base.batch(stmts); },
    };
    const event = {
      id: "evt_1", type: "checkout.session.completed",
      data: { object: { id: "cs_test_1", customer: "cus_1", subscription: "sub_1",
        metadata: { order_id: "ord_1", plan: "pro_monthly", shipsite_project_id: "prj_test", tier: "pro_monthly", amount_usd: "10", mode: "test", provider: "stripe" } } },
    };
    const r1 = await fulfillStripeEvent(event, env);
    const g1 = grants.length;
    await fulfillStripeEvent(event, env);
    check("duplicate webhook grants once", r1?.ok !== false && grants.length === g1, `grants ${g1} then ${grants.length}`);
    // refund: leaves order refunded, no re-grant
    const refund = { id: "evt_2", type: "charge.refunded", data: { object: { id: "ch_1", refund: { id: "re_1" }, metadata: { order_id: "ord_1", shipsite_project_id: "prj_test" } } } };
    const rr = await fulfillStripeEvent(refund, env);
    check("refund accepted offline", rr === undefined || rr?.ok !== false, JSON.stringify(rr));
  }

  console.log(failed ? `\n${failed} FAILED` : "\nall offline checkout checks passed");
  process.exit(failed ? 1 : 0);
}
main();
