import { Section, Cards } from "@/components/Layout";

// The paid plan shown as a reproducible worked example on one sample script —
// no counts, reviews or endorsements. Example text only.
const SCRIPT = [
  "Welcome to the team briefing.",
  "Today we cover the quarter's three wins.",
  "First: the new onboarding flow shipped on time.",
].join("\n");

function ScriptBlock({ caption }: { caption: string }) {
  return (
    <figure className="we-script">
      <figcaption className="we-script__label">{caption}</figcaption>
      <pre>{SCRIPT}</pre>
    </figure>
  );
}

export default function WorkedExample() {
  return (
    <Section
      id="paid-example"
      title="What Pro saves you, worked example"
      lead="The same 3-line demo script on both sides. The difference is what you set again each session."
      band
    >
      <div data-shipsite-moment="paid_example">
        <ScriptBlock caption="The same 3-line script both sides work from:" />
        <Cards>
          <article className="pg-plan" data-example-side="free">
            <h3>Free — by hand, every session</h3>
            <ul>
              <li>Paste the script again</li>
              <li>Set the pace to 150 wpm by hand</li>
              <li>Switch mirror mode on by hand</li>
            </ul>
          </article>
          <article className="pg-plan" data-example-side="pro">
            <h3>Pro — restored in one click</h3>
            <ul>
              <li>Script: the briefing intro, as left</li>
              <li>Pace: 150 wpm</li>
              <li>Mirror mode: on</li>
            </ul>
          </article>
        </Cards>
        <p>
          Example only: everything here is stored in your browser — nothing is
          uploaded.
        </p>
      </div>
    </Section>
  );
}
