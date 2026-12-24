import { uiStringsFor } from "@/lib/ui-strings";
import type { UiStrings } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Cards, Closing, PrimaryAction } from "@/components/Layout";
import { getRouteContent, getRouteContentOrNull } from "@/lib/content-loader";
import TeleprompterStage from "./TeleprompterStage";

export default function HomePage() {
  const content = getRouteContent("/") as {
    h1: string;
    sections: { id: string; title: string; body: string; items?: string[] }[];
    design: { accent: string };
  };
  const strings = uiStringsFor("en") as UiStrings;
  const hero = (content.sections[0] ?? { id: "teleprompter-stage", title: content.h1, body: "" });
  const rest = content.sections.slice(1);

  return (
    <>
      <SiteHeader />
      <main id="main">
        <section
          className="ss-hero ss-plate"
          data-capability="teleprompter-stage"
          data-operation="read-script"
          data-state="empty"
          data-tool-input="script"
          data-tool-output="readout"
        >
          <div className="ss-hero__head">
            <h1 id="teleprompter-stage" className="ss-hero__title">
              {content.h1}
            </h1>
            <p className="ss-hero__lead">{hero.body}</p>
          </div>
          <TeleprompterStage title={hero.title} uiStrings={strings} />
        </section>

        {rest.map((section) => {
          const isPoints = Boolean(section.items?.length);
          return (
            <Section
              key={section.id}
              id={section.id}
              title={section.title}
              body={section.body}
              points={isPoints ? (section.items as string[]) : undefined}
              cards={
                section.id === "next-take" ? (
                  <Closing
                    title=""
                    points={[
                      "Paste your script, set the pace, press Start reading — the cue line and your script are ready in the first screen.",
                    ]}
                    action={
                      <PrimaryAction
                        label={strings.toolStart}
                        href="#teleprompter-stage"
                      />
                    }
                  />
                ) : undefined
              }
            />
          );
        })}
      </main>
      <SiteFooter />
    </>
  );
}
