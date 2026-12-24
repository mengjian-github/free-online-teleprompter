import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Closing, PrimaryAction } from "@/components/Layout";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";
import ContactForm from "@/components/site/ContactForm";
import copy from "@/content/contact.json";

type Copy = {
  h1: string;
  heroText: string;
  sections: { id: string; title: string; body: string; items?: { title: string; body: string }[] }[];
  ctas?: { label: string; href: string; primary?: boolean }[];
};

export default function ContactPage() {
  const t = uiStringsFor("en") as UiStrings;
  const content = copy as unknown as Copy;
  const reach = content.sections[0];
  const issues = content.sections[1];
  const [primary, ...rest] = content.ctas ?? [];

  return (
    <>
      <SiteHeader />
      <main id="main" className="pg-doc">
        <section className="ss-section pg-head">
          <div className="ss-container pg-head__inner">
            <h1>{content.h1}</h1>
            <p className="ss-lead">{content.heroText}</p>
          </div>
        </section>

        <section className="ss-section ss-plate" id={reach?.id}>
          <div className="ss-container pg-reach">
            <div className="pg-reach__say">
              <h2>{reach?.title}</h2>
              <p className="ss-lead">{reach?.body}</p>
            </div>
            <div className="pg-reach__form">
              <h3>{t.contactFormTitle}</h3>
              <ContactForm
                labels={{
                  emailLabel: t.contactEmailLabel,
                  emailPlaceholder: t.contactEmailPlaceholder,
                  messageLabel: t.contactMessageLabel,
                  messagePlaceholder: t.contactMessagePlaceholder,
                  submit: t.contactSubmit,
                  sendingButton: t.contactSendingButton,
                  sending: t.contactSending,
                  sent: t.contactSent,
                  failed: t.contactFailed,
                  empty: t.contactEmpty,
                }}
              />
            </div>
          </div>
        </section>

        {issues ? (
          <Section
            id={issues.id}
            title={issues.title}
            lead={issues.body}
            points={(issues.items ?? []).map((item) =>
              item.body ? `${item.title} — ${item.body}` : item.title,
            )}
          />
        ) : null}

        <Closing
          title=""
          points={
            primary
              ? [primary.label]
              : []
          }
          action={
            <>
              {primary ? <PrimaryAction label={primary.label} href={primary.href} /> : null}
              {rest.map((cta) => (
                <a key={cta.href} className="ss-btn ss-btn-secondary" href={cta.href}>
                  {cta.label}
                </a>
              ))}
            </>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}
