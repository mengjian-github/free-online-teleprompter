import type { SiteConfig, SiteLocale } from "@/lib/site-config";
import DocShell from "@/components/native/DocPage";
import { Section } from "@/components/Layout";
import ContactForm from "@/components/site/ContactForm";

/** A policy page: the copy's own sections, its FAQ and a way back to the
 *  tool. Privacy, Terms, Cookies and Refund are drawn the same way on
 *  purpose — a reader who has opened one of them is reading, not shopping. */
export function LegalPage({ route, content, config, locale }: {
  route: { path: string };
  content: unknown;
  config: SiteConfig;
  locale?: SiteLocale;
}) {
  return <DocShell route={route} content={content} config={config} locale={locale} />;
}

/** The contact page: the form first (what the visitor came to do), then the
 *  copy's own sections, then a way back to the tool. */
export function ContactPage({ route, content, config, locale }: {
  route: { path: string };
  content: unknown;
  config: SiteConfig;
  locale?: SiteLocale;
}) {
  return (
    <DocShell route={route} content={content} config={config} locale={locale}>
      <Section id="contact-form" title="Send a message" lead="Tell us what happened and we will reply to the address you leave.">
        <ContactForm />
      </Section>
    </DocShell>
  );
}
