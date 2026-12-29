"use client";

// The editable worked example for the homepage: a 75-word YouTube intro that
// loads straight into the teleprompter above, with the timing the tool itself
// computes (75 words at 150 wpm = 30 seconds) checked live as the visitor edits.

import { useMemo, useState } from "react";
import { Section, Points } from "@/components/Layout";
import { countWords, formatClock, readTimeSeconds } from "@/components/native/TeleprompterStage";

const EXAMPLE_WPM = 150;

const SAMPLE_SCRIPT =
  "Hey everyone, welcome back to the channel. Today I'm showing you the three settings I change before every recording, and why each one saves me an edit later. We'll look at lighting, framing and audio, in that order, with the exact numbers I use on every shoot. By the end you'll have a repeatable pre-flight checklist for your own videos, whether you film talking heads, tutorials or product reviews. Let's get straight into it now.";

type WorkedExampleProps = {
  id: string;
  title: string;
  body: string;
};

export default function WorkedExample({ id, title, body }: WorkedExampleProps) {
  const [script, setScript] = useState(SAMPLE_SCRIPT);

  const words = useMemo(() => countWords(script), [script]);
  const seconds = readTimeSeconds(words, EXAMPLE_WPM);

  const loadIntoPrompter = () => {
    window.dispatchEvent(
      new CustomEvent("fotp:load-example", {
        detail: { script, wpm: EXAMPLE_WPM },
      }),
    );
    document.getElementById("tool")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <Section id={id} title={title}>
      <p>{body}</p>

      <div className="ss-tool ss-worked-example" data-worked-example="on">
        <label className="ss-field-label" htmlFor="worked-example-script">
          The example intro — edit anything, the timing updates as you type
        </label>
        <textarea
          id="worked-example-script"
          value={script}
          onChange={(event) => setScript(event.target.value)}
          rows={6}
          spellCheck={false}
        />
        <div className="ss-cluster tp-readout">
          <span className="tp-figure">
            <span className="tp-figure-label">Words</span>
            <strong>{words}</strong>
          </span>
          <span className="tp-figure">
            <span className="tp-figure-label">Read time at {EXAMPLE_WPM} wpm</span>
            <strong>{formatClock(seconds)}</strong>
          </span>
          <span className="tp-figure">
            <span className="tp-figure-label">Check</span>
            <strong>{seconds === Math.ceil((words / EXAMPLE_WPM) * 60) ? "matches 75 ÷ 150 × 60 = 30 s" : "recomputed live"}</strong>
          </span>
        </div>
        <div className="ss-action">
          <button type="button" className="ss-primary" onClick={loadIntoPrompter}>
            Load this into the teleprompter at 150 wpm
          </button>
        </div>
        <p className="ss-hint">
          The button fills the script box in the tool above and sets its pace to the 150 wpm YouTube
          preset; press Start reading there to see the same 30-second read on the stage.
        </p>
      </div>

      <h3>What the checked numbers mean, and where they fall short</h3>
      <p>
        The word count splits your text on whitespace, exactly as the tool&apos;s own readout does, so
        every typed word counts once and an empty edit shows zero. The read time is words divided by
        the pace, rounded up to the next second: 75 words at 150 wpm is 30 seconds, and this page
        recomputes it from your edit live. Both figures are estimates of a steady read — they assume
        you speak at a constant rate, which no real take is.
      </p>
      <Points
        items={[
          {
            title: "Limitation: the estimate ignores pauses",
            text: "The clock runs at one constant speed, so a dramatic pause or a sip of coffee puts you behind the band. Resume and seek exist for exactly that.",
          },
          {
            title: "Limitation: numbers read as typed",
            text: "“1996” lights as one word but takes longer to say. Write years and figures the way you will pronounce them.",
          },
          {
            title: "Troubleshooting: the loaded script did not appear",
            text: "Load replaces whatever was saved in this browser, including an older draft — there is one script slot by design. Press Stop in the tool and load again if a read was running.",
          },
          {
            title: "Troubleshooting: your own text reads a different length",
            text: "Check the words figure, not the paragraph look: a trailing space or an em dash counts differently than it reads. The tool and this example use the same counting rule, so the two always agree.",
          },
        ]}
      />
    </Section>
  );
}
