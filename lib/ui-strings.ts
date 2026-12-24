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

const zh: UiStrings = {
  toolTitle: "免费在线提词器",
  toolLead: "粘贴讲稿，设定语速，照着舞台上的文字读。内容不会离开这个浏览器。",
  toolFrameLabel: "提词器控件与舞台",
  toolScriptLabel: "讲稿",
  toolScriptHint: "粘贴或输入你要读的文字，它们只留在这个浏览器里。",
  toolScriptPlaceholder: "在这里粘贴讲稿……",
  toolWpmLabel: "每分钟词数",
  toolWpmUnit: "词/分",
  toolMirrorLabel: "镜像",
  toolMirrorOn: "已镜像",
  toolMirrorOff: "关闭",
  toolMoreLabel: "更多选项",
  toolCountdownLabel: "倒计时",
  toolSecondsUnit: "秒",
  toolCameraLabel: "人脸摄像头",
  toolCameraHint: "朗读时把你的脸显示在角落，方便对镜拍摄。",
  toolCameraOn: "摄像头已开",
  toolCameraError: "摄像头无法启动。请检查浏览器的摄像头权限后重试。",
  toolStart: "开始朗读",
  toolStartEmpty: "先粘贴讲稿再开始",
  toolPause: "暂停",
  toolResume: "继续",
  toolStop: "停止",
  toolCountdownStart: "准备 — {seconds}",
  toolStatusEmpty: "还没有讲稿。在上面粘贴一段，然后按“开始朗读”。",
  toolStatusReady: "就绪。按“开始朗读”开始。",
  toolStatusReading: "朗读中。空格暂停，方向键前后五秒。",
  toolStatusPaused: "已暂停。按“继续”接着读。",
  toolErrorEmpty: "开始朗读前请先粘贴讲稿。",
  toolWords: "词数",
  toolReadTime: "朗读时长",
  toolPosition: "进度",
  toolSeek: "拖动进度",
  toolSampleLabel: "试用示例",
  toolOfferTitle: "不用守着这个浏览器标签页",
  toolOfferBullet1: "把讲稿存进账号，在任何设备上打开。",
  toolOfferBullet2: "更大的舞台字号，拍摄时用遥控开始。",
  toolOfferBullet3: "朗读时舞台上没有广告。",
  toolOfferButton: "开通 Pro — 首月免费",
  toolOfferTerms: "之后 $6/月，可随时取消",
  faqTitle: "常见问题",
  backToToolTitle: "回到工具",
  backToToolBody: "本页讲的都是在浏览器里朗读自己的讲稿。工具就在那里完成这件事。",
  backToToolAction: "打开提词器",

  navHome: "提词器",
  navPricing: "定价",
  navContact: "联系我们",
  navPrivacy: "隐私",
  navPrimary: "主导航",
  brandHomeLabel: "免费在线提词器 — 首页",
  planBadge: "免费版",
  menuOpen: "打开菜单",
  menuClose: "关闭菜单",
  skipToContent: "跳到提词器",
  footerSmallprint: "在你的浏览器里、在本设备上运行。无需账号、无水印、不上传。",

  contactFormTitle: "发送消息",
  contactEmailLabel: "用于回复的邮箱",
  contactEmailPlaceholder: "you@example.com",
  contactMessageLabel: "你的消息",
  contactMessagePlaceholder: "发生了什么、你用的哪个浏览器、你原本期待什么。",
  contactSubmit: "发送消息",
  contactSendingButton: "发送中…",
  contactSending: "正在发送你的消息…",
  contactSent: "消息已保存。我们会回复你留下的邮箱。",
  contactFailed: "消息未能保存，请再试一次。",
  contactEmpty: "请先写下你的消息再发送。",

  pricingMonthly: "按月",
  pricingYearly: "按年",
  pricingFreeCta: "打开提词器",
  pricingProCta: "开始 7 天免费试用",
  pricingLifetimeCta: "购买 Pro 终身版",
  pricingRecommended: "推荐",
  pricingTablePlan: "套餐",
  pricingTableWhat: "你得到什么",
};

const strings: Record<string, UiStrings> = { en, zh };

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
