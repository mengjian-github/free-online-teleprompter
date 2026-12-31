import type { ReactNode } from "react";
import copyJson from "@/content/autocue-online.json";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Points, Faq, Closing } from "@/components/Layout";
import TeleprompterStage from "./TeleprompterStage";

type AutocueItem = string | { title?: string; body?: string; text?: string };

type AutocueSection = {
  id: string;
  title: string;
  body?: string;
  items?: AutocueItem[];
};

type AutocueCopy = {
  h1: string;
  heroText?: string;
  sections: AutocueSection[];
  faq?: { question: string; answer: string }[];
  keepGoing?: AutocueSection;
};

const copy = copyJson as unknown as AutocueCopy;

function points(items: AutocueItem[] | undefined) {
  return (items ?? [])
    .map((item) =>
      typeof item === "string"
        ? { text: item }
        : { title: item.title, text: item.body ?? item.text ?? "" },
    )
    .filter((item) => item.title || item.text);
}

const related = [
  { label: "Open the teleprompter", href: "/" },
  { label: "About Free Online Teleprompter", href: "/about/" },
  { label: "Pricing", href: "/pricing/" },
  { label: "Privacy policy", href: "/privacy/" },
  { label: "Contact & support", href: "/contact/" },
];

export default function AutocuePage() {
  const strings = uiStringsFor("en") as UiStrings;
  const closing = copy.keepGoing;
  const sections = copy.sections ?? [];
  const faq = copy.faq ?? [];

  return (
    <>
      <SiteHeader />
      <main id="main">
        <TeleprompterStage
          t={strings}
          language="en"
          title={copy.h1}
          intro={copy.heroText}
        />
        {sections.map((section, index) => {
          const list = points(section.items);
          return (
            <Section
              key={section.id}
              id={section.id}
              title={section.title}
              band={index % 2 === 1}
            >
              {section.body ?? null}
              {list.length ? (
                <Points
                  items={list.map((item) => ({
                    title: item.title,
                    text: item.text,
                  }))}
                />
              ) : null}
            </Section>
          );
        })}
        {faq.length ? (
          <Section id="faq" title={strings.faqTitle}>
            <Faq
              items={faq.map((entry) => ({
                question: entry.question,
                answer: entry.answer,
              }))}
            />
          </Section>
        ) : null}
        <Section id="related" title="Keep reading">
          <nav className="pg-actions" aria-label="Related pages">
            {related.map((link) => (
              <a key={link.href} href={link.href} className="ss-secondary">
                {link.label}
              </a>
            ))}
          </nav>
        </Section>
        {closing ? (
          <Closing
            id={closing.id}
            title={closing.title}
            line={closing.body as ReactNode}
            action={
              <a className="ss-primary" href="#tool">
                {strings.toolStartEmpty ?? "Add a script to start"}
              </a>
            }
          />
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
