import type { UiStrings } from "./ui-strings";

/**
 * The tool spec's capability contract (tool-specs.json, teleprompter-stage).
 * The stage itself runs in the browser; this module states the contract the
 * site's checks drive: one input (the script), one output (the readout), and
 * the DOM hooks the acceptance samples press.
 */
export const teleprompterStage = {
  id: "teleprompter-stage",
  operation: "read",
  /** Inputs the tool takes, by name, as the acceptance samples name them. */
  inputs: [
    { id: "script", kind: "text", label: "Script" },
    { id: "wordsperminute", kind: "number", label: "Words per minute" },
  ],
  /** Outputs it produces: the readout figures and the scrolling stage. */
  outputs: [
    { id: "readout", kind: "readout" },
    { id: "stage", kind: "visual" },
  ],
  /** The DOM hooks QA presses: the tool root, the start control, the readout. */
  hooks: {
    root: "[data-capability='teleprompter-stage'][data-operation='read']",
    start: "#prompter-start",
    readout: "[data-readout]",
  },
} as const;

export type Capability = typeof teleprompterStage;

/** Local, browser-side processing the capability contract promises. */
export const capabilityRunners = {
  read(text: string, wordsPerMinute: number) {
    const trimmed = text.trim();
    const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
    const wpm = Math.min(260, Math.max(70, Math.round(wordsPerMinute) || 130));
    return {
      wordCount,
      wpm,
      readTimeSeconds: wordCount ? (wordCount / wpm) * 60 : 0,
      durationSeconds: wordCount ? (wordCount / wpm) * 60 : 1,
    };
  },
};

/** Capability ids this site ships. */
export const capabilities = { "teleprompter-stage": teleprompterStage } as const;

export type CapabilityId = keyof typeof capabilities;

/** The string keys the tool's copy comes from, typed so a typo fails the build. */
export type { UiStrings };
