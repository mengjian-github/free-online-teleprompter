"use client";

import { useState } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Faq, Section } from "@/components/Layout";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";
import copy from "@/content/pricing.json";

type Tier = {
  id: string;
  name: string;
  price: string;
  per: string;
  sub?: string;
  terms: string;
  bullets: string[];
  cta: string;
  href: string;
  checkout?: boolean;
  recommended?: boolean;
};

const FREE: Tier = {
  id: "free",
  name: "Free",
  price: "$0",
  per: "forever",
  terms: "No account, no watermark, no server quota.",
  bullets: [
    "Full reading stage with mirror mode",
    "Clean local webcam recording",
    "1 local working draft, 0 saved presets",
  ],
  cta: "pricingFreeCta",
  href: "/",
};

const MONTHLY: Tier = {
  id: "pro",
  name: "Pro",
  price: "$10",
  per: "per month",
  sub: "7-day free trial, then $10/month",
  terms: "Cancel anytime. First-time Pro customers only.",
  bullets: [
    "Reusable cue sheets and presentation presets on this device",
    "Up to 100 cue sheets and 30 presets",
    "No server quota — everything stays local",
  ],
  cta: "pricingProCta",
  href: "/api/pay/checkout?plan=pro",
  checkout: true,
  recommended: true,
};

const ANNUAL: Tier = {
  id: "pro-annual",
  name: "Pro",
  price: "$5.00",
  per: "per month, billed yearly",
  sub: "$59.99/year — save 50%",
  terms: "Billed once a year at $59.99. Cancel anytime.",
  bullets: [
    "The same local cue-sheet and preset library as Pro monthly",
    "Up to 100 cue sheets and 30 presets",
    "One yearly charge of $59.99",
  ],
  cta: "pricingProCta",
  href: "/api/pay/checkout?plan=pro-annual",
  checkout: true,
  recommended: true,
};

const LIFETIME: Tier = {
  id: "pro-lifetime",
  name: "Pro Lifetime",
  price: "$159.99",
  per: "once, no renewal",
  terms: "Paid once. Nothing renews.",
  bullets: [
    "Local cue sheets and presentation presets on this device",
    "No recurring charge",
    "Stays in that browser on that device",
  ],
  cta: "pricingLifetimeCta",
  href: "/api/pay/checkout?plan=pro-lifetime",
  checkout: true,
};

function PlanCard({
  tier,
  label,
  checkoutLabel,
}: {
  tier: Tier;
  label: (key: keyof UiStrings) => string;
  checkoutLabel: string;
}) {
  const cta = label(tier.cta as keyof UiStrings);
  return (
    <article
      className={`pg-plan${tier.recommended ? " pg-plan--rec" : ""}`}
      data-plan-card
      data-tier={tier.id}
    >
      <h3 className="pg-plan__name">{tier.name}</h3>
      <p className="pg-plan__price">
        <span className="pg-plan__amount">{tier.price}</span>{" "}
        <span className="pg-plan__per">{tier.per}</span>
      </p>
      {tier.sub ? <p className="pg-plan__sub">{tier.sub}</p> : null}
      <ul className="pg-plan__bullets">
        {tier.bullets.map((bullet) => (
          <li key={bullet}>{bullet}</li>
        ))}
      </ul>
      {tier.checkout ? (
        <a
          className="ss-btn ss-btn-primary pg-plan__cta"
          href={tier.href}
          data-shipsite-checkout=""
          data-product={tier.id}
          data-shipsite-cta="pricing"
          data-shipsite-moment="page"
          data-shipsite-offer={tier.id}
        >
          {cta}
        </a>
      ) : (
        <a className="ss-btn ss-btn-primary pg-plan__cta" href={tier.href}>
          {cta}
        </a>
      )}
      <p className="pg-plan__terms">{tier.terms}</p>
      {tier.recommended ? (
        <p className="pg-plan__rec">{label("pricingRecommended")}</p>
      ) : null}
      <span className="sr-only">{checkoutLabel}</span>
    </article>
  );
}

export default function PricingPage() {
  const t = uiStringsFor("en") as UiStrings;
  const label = (key: keyof UiStrings) => String(t[key] ?? "");
  const [period, setPeriod] = useState<"monthly" | "yearly">("yearly");
  const plans = period === "yearly" ? [FREE, ANNUAL] : [FREE, MONTHLY];
  const compare = (copy.sections[1]?.items ?? []) as { title: string; body: string }[];

  return (
    <>
      <SiteHeader />
      <main id="main" className="pg-doc">
        <section className="ss-section pg-head">
          <div className="ss-container pg-head__inner">
            <h1>{copy.h1}</h1>
            <p className="ss-lead">{copy.heroText}</p>
            <div className="pg-billing" role="group" aria-label={label("pricingMonthly")}>
              <button
                type="button"
                className={`pg-billing__btn${period === "monthly" ? " is-on" : ""}`}
                aria-pressed={period === "monthly"}
                onClick={() => setPeriod("monthly")}
              >
                {label("pricingMonthly")}
              </button>
              <button
                type="button"
                className={`pg-billing__btn${period === "yearly" ? " is-on" : ""}`}
                aria-pressed={period === "yearly"}
                onClick={() => setPeriod("yearly")}
              >
                {label("pricingYearly")}
              </button>
            </div>
          </div>
        </section>

        <section className="ss-section ss-plate pg-plans" id="plans">
          <div className="ss-container">
            <div className="pg-plans__grid">
              {plans.map((tier) => (
                <PlanCard key={`${period}-${tier.id}`} tier={tier} label={label} checkoutLabel="" />
              ))}
            </div>

            <h2 className="pg-lifetime__title">{LIFETIME.name}</h2>
            <div className="pg-plans__grid pg-plans__grid--single">
              <PlanCard tier={LIFETIME} label={label} checkoutLabel="" />
            </div>
          </div>
        </section>

        <section className="ss-section" id="compare-plans">
          <div className="ss-container">
            <div className="pg-head__inner">
              <h2>{copy.sections[1]?.title}</h2>
              <p className="ss-lead">{copy.sections[1]?.body}</p>
            </div>
            <div className="ss-scroll">
              <table className="ss-table pg-table">
                <thead>
                  <tr>
                    <th scope="col">{label("pricingTablePlan")}</th>
                    <th scope="col">{label("pricingTableWhat")}</th>
                  </tr>
                </thead>
                <tbody>
                  {compare.map((row) => (
                    <tr key={row.title}>
                      <th scope="row">{row.title}</th>
                      <td>{row.body}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <Section id="pricing-faq" title={label("faqTitle")}>
          <Faq items={(copy.faq ?? []) as { question: string; answer: string }[]} />
        </Section>

        <Section id="back-to-tool" title={label("backToToolTitle")} lead={label("backToToolBody")}>
          <a className="ss-btn ss-btn-primary" href="/#teleprompter-stage">
            {label("backToToolAction")}
          </a>
        </Section>
      </main>
      <SiteFooter />
    </>
  );
}
