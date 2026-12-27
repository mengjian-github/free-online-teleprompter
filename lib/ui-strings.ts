// The site's own words, one key per string a page or tool renders.
// Pages pass uiStringsFor(language) to their tools; a client component never
// imports lib/site-config. Keys are stable: a page looks its copy up by name.
// Every price shown here comes from the pricing contract's entry offer.

export type UiStrings = {
  /* ── The tool ─────────────────────────────────────────────────────────── */
  toolTitle: string;
  toolLead: string;
  toolFrameLabel: string;
  toolScriptLabel: string;
  toolScriptHint: string;
  toolScriptPlaceholder: string;
  toolWpmLabel: string;
  toolWpmUnit: string;
  toolMirrorLabel: string;
  toolMirrorOn: string;
  toolMirrorOff: string;
  toolMoreLabel: string;
  toolCountdownLabel: string;
  toolSecondsUnit: string;
  toolCameraLabel: string;
  toolCameraHint: string;
  toolCameraOn: string;
  toolCameraError: string;
  toolMicLabel: string;
  toolMicOn: string;
  toolRecordStart: string;
  toolRecordStop: string;
  toolRecordDiscard: string;
  toolRecordDownload: string;
  toolRecordLive: string;
  toolRecordHint: string;
  toolRecordError: string;
  toolRecordNeedSource: string;
  toolRecordPreviewLabel: string;
  toolStart: string;
  toolStartEmpty: string;
  toolPause: string;
  toolResume: string;
  toolStop: string;
  toolCountdownStart: string;
  toolStatusEmpty: string;
  toolStatusReady: string;
  toolStatusReading: string;
  toolStatusPaused: string;
  toolErrorEmpty: string;
  toolWords: string;
  toolReadTime: string;
  toolPosition: string;
  toolSeek: string;
  toolSampleLabel: string;
  toolOfferTitle: string;
  toolOfferBullet1: string;
  toolOfferBullet2: string;
  toolOfferBullet3: string;
  toolOfferButton: string;
  toolOfferTerms: string;
  faqTitle: string;
  backToToolTitle: string;
  backToToolBody: string;
  backToToolAction: string;
  closingAction?: string;

  /* ── The chrome ───────────────────────────────────────────────────────── */
  navHome: string;
  navPricing: string;
  navContact: string;
  navPrivacy: string;
  navPrimary: string;
  brandHomeLabel: string;
  planBadge: string;
  menuOpen: string;
  menuClose: string;
  skipToContent: string;
  footerSmallprint: string;

  /* ── Contact ──────────────────────────────────────────────────────────── */
  contactFormTitle: string;
  contactEmailLabel: string;
  contactEmailPlaceholder: string;
  contactMessageLabel: string;
  contactMessagePlaceholder: string;
  contactSubmit: string;
  contactSendingButton: string;
  contactSending: string;
  contactSent: string;
  contactFailed: string;
  contactEmpty: string;

  /* ── Pricing ──────────────────────────────────────────────────────────── */
  pricingMonthly: string;
  pricingYearly: string;
  pricingFreeCta: string;
  pricingProCta: string;
  pricingLifetimeCta: string;
  pricingRecommended: string;
  pricingTablePlan: string;
  pricingTableWhat: string;
};

const en: UiStrings = {
  toolTitle: "Free Online Teleprompter",
  toolLead: "Paste your script, set the pace, and read it off the stage. Nothing leaves this browser.",
  toolFrameLabel: "Teleprompter controls and stage",
  toolScriptLabel: "Script",
  toolScriptHint: "Paste or type the words you will read. They stay in this browser.",
  toolScriptPlaceholder: "Paste your script here…",
  toolWpmLabel: "Words per minute",
  toolWpmUnit: "wpm",
  toolMirrorLabel: "Mirror",
  toolMirrorOn: "Mirrored",
  toolMirrorOff: "Off",
  toolMoreLabel: "More options",
  toolCountdownLabel: "Countdown",
  toolSecondsUnit: "s",
  toolCameraLabel: "Face cam",
  toolCameraHint: "Shows your face in the corner while you read, for framed takes.",
  toolCameraOn: "Camera on",
  toolCameraError: "The camera could not start. Check the browser's camera permission and try again.",
  toolMicLabel: "Microphone",
  toolMicOn: "Record microphone audio",
  toolRecordStart: "Start recording",
  toolRecordStop: "Stop recording",
  toolRecordDiscard: "Discard recording",
  toolRecordDownload: "Download recording",
  toolRecordLive: "Recording",
  toolRecordHint: "The recording stays on this device. Nothing is uploaded.",
  toolRecordError: "Recording could not start. Check the browser's camera and microphone permissions and try again.",
  toolRecordNeedSource: "Turn on the camera or the microphone under More options before recording.",
  toolRecordPreviewLabel: "Preview of your local recording",
  toolStart: "Start reading",
  toolStartEmpty: "Add a script to start",
  toolPause: "Pause",
  toolResume: "Resume",
  toolStop: "Stop",
  toolCountdownStart: "Ready — {seconds}",
  toolStatusEmpty: "No script yet. Paste one above, then press Start reading.",
  toolStatusReady: "Ready. Press Start reading to begin.",
  toolStatusReading: "Reading. Space pauses; the arrows move five seconds.",
  toolStatusPaused: "Paused. Press Resume to continue.",
  toolErrorEmpty: "Add a script before you start reading.",
  toolWords: "Words",
  toolReadTime: "Read time",
  toolPosition: "Position",
  toolSeek: "Seek",
  toolSampleLabel: "Try a sample",
  toolOfferTitle: "Read without the browser tab",
  toolOfferBullet1: "Save scripts to your account and open them on any device.",
  toolOfferBullet2: "Larger stage text and a remote start for framed takes.",
  toolOfferBullet3: "No ads on the stage while you read.",
  toolOfferButton: "Start Pro — first month free",
  toolOfferTerms: "then $6/month, cancel anytime",
  faqTitle: "Questions",
  backToToolTitle: "Back to the tool",
  backToToolBody: "Everything on this page is about reading your own script in the browser. The tool is where you do it.",
  backToToolAction: "Open the teleprompter",

  navHome: "Teleprompter",
  navPricing: "Pricing",
  navContact: "Contact",
  navPrivacy: "Privacy",
  navPrimary: "Main",
  brandHomeLabel: "Free Online Teleprompter — home",
  planBadge: "Free plan",
  menuOpen: "Open menu",
  menuClose: "Close menu",
  skipToContent: "Skip to the teleprompter",
  footerSmallprint:
    "Runs in your browser on this device. No account, no watermark, no upload.",

  contactFormTitle: "Send a message",
  contactEmailLabel: "Your email for the reply",
  contactEmailPlaceholder: "you@example.com",
  contactMessageLabel: "Your message",
  contactMessagePlaceholder: "What happened, which browser you used, and what you expected.",
  contactSubmit: "Send message",
  contactSendingButton: "Sending…",
  contactSending: "Sending your message…",
  contactSent: "Message stored. We will reply to the address you left.",
  contactFailed: "The message could not be stored. Please try again.",
  contactEmpty: "Write your message before sending.",

  pricingMonthly: "Monthly",
  pricingYearly: "Yearly",
  pricingFreeCta: "Open the teleprompter",
  pricingProCta: "Start the 7-day free trial",
  pricingLifetimeCta: "Get Pro Lifetime",
  pricingRecommended: "Recommended",
  pricingTablePlan: "Plan",
  pricingTableWhat: "What you get",
};

const strings: Record<string, UiStrings> = { en };

/** The site's words for a language, falling back to English. */
export function uiStringsFor(language?: string): UiStrings {
  const code = (language || "en").slice(0, 2).toLowerCase();
  return strings[code] ?? en;
}

/** Replaces "{name}" placeholders in a string with the given values. */
export function formatMessage(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match,
  );
}
