import type { ReactNode } from "react";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Faq } from "@/components/Layout";

type DocItem = { title?: string; body?: string; text?: string } | string;

export type DocSection = {
  id: string;
  title: string;
  body?: string;
  items?: DocItem[];
  steps?: DocItem[];
};

export type DocCopy = {
  title: string;
  description: string;
  h1: string;
  heroText?: string;
  sections: DocSection[];
  faq?: { question: string; answer: string }[];
  ctas?: { label: string; href: string; primary?: boolean }[];
};

const LINK_RE = /\[([^\]]+)\]\(([^)]+)\)/g;

/** The copy's inline [label](target) links: rendered as anchors, never raw brackets. */
function withLinks(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  LINK_RE.lastIndex = 0;
  while ((match = LINK_RE.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(
      <a key={`l-${match.index}`} href={match[2]}>
        {match[1]}
      </a>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function paragraphs(body: string | undefined): ReactNode[] {
  if (!body) return [];
  return body
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk, i) => <p key={i}>{withLinks(chunk)}</p>);
}

function itemText(item: DocItem): { head?: string; body: string } {
  if (typeof item === "string") return { body: item };
  return { head: item.title, body: item.body ?? item.text ?? "" };
}

/**
 * The legal and policy pages: a title, its sections in order, an optional
 * FAQ, and one way back into the tool. Each page passes its own approved copy;
 * the reading column, the heading steps and the list rhythm are shared.
 */
export default function DocPage({
  copy,
  language = "en",
  related,
}: {
  copy: DocCopy;
  language?: string;
  related?: { label: string; href: string }[];
}) {
  const t = uiStringsFor(language) as UiStrings;
  const sections = copy.sections ?? [];
  const faq = copy.faq ?? [];

  // A doc page's schema is this page's structured data, and it ships from the
  // copy the page already receives: PageRenderer owns <head> and emits this
  // same `content.schema` as the page's one JSON-LD script in the head, from
  // the pinned shell. `copy` is that content JSON, so nothing is written a
  // second time — authored JSX stays free of <script> and
  // dangerouslySetInnerHTML, which site code may never contain.

  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="ss-hero">
          <div className="pg-doc">
            <h1 className="pg-doc__title">{copy.h1}</h1>
            {copy.heroText
              ? copy.heroText
                  .split(/\n{2,}/)
                  .map((chunk) => chunk.trim())
                  .filter(Boolean)
                  .map((chunk, i) => (
                    <p key={i} className="ss-lead">
                      {withLinks(chunk)}
                    </p>
                  ))
              : null}
          </div>
        </section>

        <div className="pg-doc pg-doc__body">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="pg-doc__section">
              <h2>{section.title}</h2>
              {paragraphs(section.body)}
              {section.items?.length ? (
                <ul className="pg-doc__list">
                  {section.items.map((item, i) => {
                    const { head, body } = itemText(item);
                    return (
                      <li key={i}>
                        {head ? <strong className="pg-doc__sub">{head}</strong> : null}
                        {head && body ? <br /> : null}
                        {withLinks(body)}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {section.steps?.length ? (
                <ol className="pg-doc__list">
                  {section.steps.map((step, i) => {
                    const { head, body } = itemText(step);
                    return (
                      <li key={i}>
                        {head ? <strong className="pg-doc__sub">{head}</strong> : null}
                        {head && body ? <br /> : null}
                        {withLinks(body)}
                      </li>
                    );
                  })}
                </ol>
              ) : null}
            </section>
          ))}

          {faq.length ? (
            <section id="questions" className="pg-doc__section">
              <h2>{t.faqTitle}</h2>
              <Faq items={faq} />
            </section>
          ) : null}

          {copy.ctas?.length ? (
            <nav className="pg-actions" aria-label={t.backToToolTitle}>
              {copy.ctas.map((cta) => (
                <a
                  key={cta.href + cta.label}
                  href={cta.href}
                  className={cta.primary ? "ss-primary" : "ss-secondary"}
                >
                  {cta.label}
                </a>
              ))}
            </nav>
          ) : null}

          {related?.length ? (
            <nav className="pg-actions" aria-label="Related pages">
              {related.map((link) => (
                <a key={link.href} href={link.href} className="ss-secondary">
                  {link.label}
                </a>
              ))}
            </nav>
          ) : null}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
