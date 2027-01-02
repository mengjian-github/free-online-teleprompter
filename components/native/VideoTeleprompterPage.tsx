import type { ReactNode } from "react";
import copyJson from "@/content/video-teleprompter.json";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Points, Faq, Closing } from "@/components/Layout";

type VtItem = string | { title?: string; body?: string };

type VtSection = {
  id: string;
  title: string;
  body?: string;
  items?: VtItem[];
};

type VtCopy = {
  h1: string;
  heroText?: string;
  sections: VtSection[];
  faq?: { question: string; answer: string }[];
};

const copy = copyJson as unknown as VtCopy;

function points(items: VtItem[] | undefined) {
  return (items ?? [])
    .map((item) =>
      typeof item === "string"
        ? { text: item }
        : { title: item.title, text: item.body ?? "" },
    )
    .filter((item) => item.title || item.text);
}

function paragraphs(body: string | undefined): ReactNode[] {
  if (!body) return [];
  return body
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk, i) => <p key={i}>{chunk}</p>);
}

export default function VideoTeleprompterPage() {
  const strings = uiStringsFor("en") as UiStrings;
  const sections = copy.sections ?? [];
  const faq = copy.faq ?? [];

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
                      {chunk}
                    </p>
                  ))
              : null}
          </div>
        </section>
        <div className="pg-doc pg-doc__body">
          {sections.map((section, index) => (
            <section key={section.id} id={section.id} className="pg-doc__section">
              <h2>{section.title}</h2>
              {paragraphs(section.body)}
              {points(section.items).length ? (
                <Points items={points(section.items)} />
              ) : null}
            </section>
          ))}
          {faq.length ? (
            <section id="questions" className="pg-doc__section">
              <h2>{strings.faqTitle}</h2>
              <Faq items={faq} />
            </section>
          ) : null}
          <nav className="pg-actions" aria-label="Back to the tool">
            <a href="/" className="ss-primary">
              Open the video teleprompter
            </a>
          </nav>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
