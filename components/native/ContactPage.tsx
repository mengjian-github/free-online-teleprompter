import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Points, Closing } from "@/components/Layout";
import ContactForm from "@/components/site/ContactForm";
import copy from "@/content/contact.json";

type CopyItem = { title: string; body: string };
type Copy = {
  h1: string;
  heroText: string;
  sections: { id: string; title: string; body: string; items?: CopyItem[] }[];
  ctas?: { label: string; href: string; primary?: boolean }[];
};

/** Copy as the plan wrote it: markdown links stay links, every other word stays exactly as written. */
function inline(text: string): ReactNode[] {
  return text.split(/(\[[^\]]+\]\([^)\s]+\))/g).map((part, index) => {
    const match = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (match) {
      return (
        <a key={index} href={match[2]}>
          {match[1]}
        </a>
      );
    }
    return part;
  });
}

export default function ContactPage() {
  const content = copy as unknown as Copy;
  const howTo = content.sections.find((section) => section.id === "what-to-write");
  const limits = content.sections.find((section) => section.id === "limits-of-help");
  const [primary] = content.ctas ?? [];

  return (
    <>
      <SiteHeader />
      <main id="main" className="pg-doc">
        <section className="ss-section pg-head">
          <div className="ss-container pg-head__inner">
            <h1>{content.h1}</h1>
            <p className="ss-lede">{renderCopy(content.heroText)}</p>
          </div>
        </section>

        {howTo ? (
          <Section id={howTo.id} title={howTo.title} aside={<ContactForm />}>
            <div className="ss-flow">
              <p>{inline(howTo.body)}</p>
            </div>
            <Points
              items={(howTo.items ?? []).map((item) => ({ title: item.title, text: item.body }))}
            />
          </Section>
        ) : null}

        {limits ? (
          <Section id={limits.id} title={limits.title}>
            <div className="ss-flow">
              <p>{inline(limits.body)}</p>
            </div>
          </Section>
        ) : null}

        <Closing
          id="back-to-the-tool"
          title="Back to reading"
          line="Your script never leaves the browser — open the stage and pick up where you left off."
          action={
            primary ? (
              <a className="ss-primary" href={primary.href}>
                {primary.label}
              </a>
            ) : (
              <a className="ss-primary" href="/">
                Back to the teleprompter
              </a>
            )
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}


function renderCopy(value: string) {
  const text = String(value ?? "");
  const chunks = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return chunks.map((chunk, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(chunk);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
    if (!link) return chunk;
    const label = link[1];
    const href = link[2];
    if (href.startsWith("https://")) {
      return <a key={index} href={href} data-prose-link="" rel="nofollow noopener" target="_blank">{label}</a>;
    }
    return <a key={index} href={href} data-prose-link="">{label}</a>;
  });
}
