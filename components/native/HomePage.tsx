import { uiStringsFor } from "@/lib/ui-strings";
import type { UiStrings } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Points, Faq, Closing } from "@/components/Layout";
import TeleprompterStage from "./TeleprompterStage";
import WorkedExample from "@/components/site/WorkedExample";

type HomeItem = string | { title: string; body: string };

type HomeSection = {
  id: string;
  title: string;
  body: string;
  items?: HomeItem[];
  table?: { caption: string; head: string[]; rows: string[][] };
  after?: string;
  image?: { src: string; alt: string; caption: string };
};

type HomeCopy = {
  h1: string;
  heroText?: string;
  sections: HomeSection[];
  faq?: { question: string; answer: string }[];
  keepGoing?: HomeSection;
};

const FAQ_FIGURE_BARS: { label: string; seconds: number }[] = [
  { label: "130 wpm", seconds: 35 },
  { label: "150 wpm", seconds: 30 },
  { label: "170 wpm", seconds: 27 },
];

function SectionTable({ table }: { table: NonNullable<HomeSection["table"]> }) {
  return (
    <table className="ss-table pg-table">
      <caption>{table.caption}</caption>
      <thead>
        <tr>
          {table.head.map((cell) => (
            <th key={cell} scope="col">{cell}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row, index) => (
          <tr key={index}>
            {row.map((cell, cellIndex) => (
              <td key={cellIndex}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PaceFigure() {
  return (
    <figure className="ss-pace-figure">
      <figcaption>75 words of script, timed by the tool&apos;s own readout at each YouTube pace preset</figcaption>
      {FAQ_FIGURE_BARS.map((bar) => (
        <div key={bar.label} className="ss-pace-row">
          <span className="ss-pace-label">{bar.label}</span>
          <span className="ss-pace-bar" style={{ width: `${(bar.seconds / 40) * 100}%` }}>
            {bar.seconds} s
          </span>
        </div>
      ))}
    </figure>
  );
}

export default function HomePage({ content, config }: { content: unknown; config: unknown }) {
  const copy = content as HomeCopy;
  const strings = uiStringsFor("en") as UiStrings;
  const closing = copy.keepGoing;
  const body = copy.sections;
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
        {body.map((section, index) => {
          if (section.id === "worked-example") {
            return (
              <WorkedExample key={section.id} id={section.id} title={section.title} body={section.body} />
            );
          }
          return (
            <Section
              key={section.id}
              id={section.id}
              title={section.title}
              band={index % 2 === 1}
            >
              {section.body}
              {points(section.items).length ? (
                <Points items={points(section.items)} />
              ) : null}
              {section.table ? <SectionTable table={section.table} /> : null}
              {section.after ? <p>{section.after}</p> : null}
              {section.image ? (
                <figure className="ss-figure">
                  <img src={section.image.src} alt={section.image.alt} loading="lazy" />
                  <figcaption>{section.image.caption}</figcaption>
                </figure>
              ) : null}
            </Section>
          );
        })}
        {copy.faq?.length ? (
          <Section id="faq" title="Questions about the teleprompter">
            <PaceFigure />
            <Faq items={copy.faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
            <p>
              For how the reading stage works and what stays on your device, see{" "}
              <a href="/about/">About Free Online Teleprompter</a>.
            </p>
          </Section>
        ) : null}
        {closing ? (
          <Closing
            id={closing.id}
            title={closing.title}
            line={closing.body}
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
