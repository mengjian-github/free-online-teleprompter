import { uiStringsFor } from "@/lib/ui-strings";
import type { UiStrings } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Points, Faq, Closing } from "@/components/Layout";
import TeleprompterStage from "./TeleprompterStage";
import WorkedExample from "@/components/site/WorkedExample";

type HomeSection = {
  id: string;
  title: string;
  body: string;
  items?: (string | { title: string; body: string })[];
};

type HomeCopy = {
  h1: string;
  heroText?: string;
  sections: HomeSection[];
  faq?: { question: string; answer: string }[];
};

export default function HomePage({ content, config }: { content: unknown; config: unknown }) {
  const copy = content as HomeCopy;
  const strings = uiStringsFor("en") as UiStrings;
  const [first, ...rest] = copy.sections;
  const closing = rest.find((section) => section.id === "keep-going");
  const body = rest.filter((section) => section !== closing);
  const points = (items: HomeSection["items"]) =>
    (items ?? [])
      .map((item) =>
        typeof item === "string"
          ? { text: item }
          : { title: item.title, text: item.body },
      )
      .filter((item) => item.title || item.text);

  return (
    <>
      <SiteHeader />
      <main id="main">
        <TeleprompterStage t={strings} language="en" title={copy.h1} intro={copy.heroText} />
        <WorkedExample />
        {first ? (
          <Section id={first.id} title={first.title}>
            {first.body}
            {points(first.items).length ? (
              <Points items={points(first.items)} />
            ) : null}
          </Section>
        ) : null}
        {body.map((section) => (
          <Section key={section.id} id={section.id} title={section.title} band={body.indexOf(section) % 2 === 1}>
            {section.body}
            {points(section.items).length ? (
              <Points items={points(section.items)} />
            ) : null}
          </Section>
        ))}
        {copy.faq?.length ? (
          <Section id="faq" title="Questions about the teleprompter">
            <Faq items={copy.faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
          </Section>
        ) : null}
        {closing ? (
          <Closing
            id={closing.id}
            title={closing.title}
            line={closing.body}
            action={
              <a className="ss-primary" href="#teleprompter-stage">
                {strings.toolStart ?? "Start reading"}
              </a>
            }
          />
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
