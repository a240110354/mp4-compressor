// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Site chrome
  skipToContent: "Skip to main content",
  menu: "Menu",
  closeMenu: "Close menu",

  // Tool inputs
  chooseFile: "Choose an MP4",
  dropHere: "Drag an MP4 here, or",
  browse: "Choose file",
  fileNote: "MP4 only · compressed on your device · nothing is uploaded",
  limitLabel: "Target file size (MB)",
  limitHint: "The tool aims just under it and reports the exact bytes.",
  resolutionLabel: "Resolution",
  resKeep: "Keep original",
  res1080: "1080p",
  res720: "720p",
  res480: "480p",
  audioLabel: "Audio track",
  audioKeep: "Keep audio (128 kbps)",
  audioDrop: "Remove audio",
  compress: "Compress",
  notReadyHint: "Choose an MP4 to start.",
  missingLimit: "Type a target file size greater than 0.",

  // Working states
  stageRead: "Reading the video…",
  stageVideo: "Encoding video",
  stageAudio: "Encoding audio",
  stageWrite: "Writing the MP4…",
  updating: "Updating with your new settings…",

  // Result receipt
  resultTitle: "Fits under your limit",
  receiptLength: "Length",
  receiptTarget: "Your limit",
  receiptOriginal: "Original",
  receiptCompressed: "Compressed",
  receiptSaved: "Saved",
  receiptVideo: "Video",
  receiptAudio: "Audio",
  receiptAudioNone: "no audio track",
  receiptOutput: "Output",
  receiptBitrate: "Video bitrate",
  sampleTag: "Sample preview",
  sampleNote: "A short sample cut from your video, encoded with the same settings — not the final file. The download below is the full, byte-checked video.",
  downloadMp4: "Download MP4",
  downloadHint: "Measured and confirmed before this button appears.",
  resultUnreachable: "This limit is not reachable at watchable quality for a video this long. Raise the target, remove the audio track, or pick a lower resolution.",
  resultOverBytes: "The finished file is over your limit by {mb} MB. Raise the target a little and compress again.",

  // Errors
  errorEmpty: "Choose an MP4 to compress.",
  errorLimit: "The target file size must be greater than 0.",
  errorType: "This tool compresses MP4 files. Some phones save MOV and some apps produce MKV or WebM — re-export as MP4 in the app that made the recording, then compress.",
  errorLoad: "The file could not be read. If it plays in another player but fails here, describe it through the contact page.",
  errorEncode: "Encoding stopped part-way. Your file is still chosen — check the settings and try again.",
  errorTooLarge: "This file is over the free limit of {limit}. The tool keeps to one full file at a time while payments are closed.",
  errorBrowser: "This browser can't run the compressor: it lacks WebCodecs video encoding. A current Chrome, Edge, Firefox or Safari will work.",
  retry: "Try again",
  removeFile: "Remove file",

  // Privacy + samples
  privacyNote: "Runs entirely in your browser — your video is never uploaded.",
  trySample: "Try a sample clip",
  trySampleNote: "Sample clip stored on this site — run it to see the whole loop.",
  sampleCredit: "Sample: “Big Buck Bunny” © Blender Foundation · bigbuckbunny.org · CC BY 3.0.",
  sampleError: "The sample clip could not load — check your connection and try again.",
  sampleBadge: "Sample",
  beforeWord: "Original",
  resultWord: "Compressed result",
  tryItLabel: "Load this sample in the tool",
  emptyOutput: "The receipt lands here after your first compression.",
  estimatePlan: "At {limit} MB the picture gets ≈{kbps} kbps at {height}p; audio: {audio}. Projected size {size}.",
  estimateFits: "Your file ({size}) already fits under {limit} MB — it will be repacked to a clean, web-optimized MP4 without re-encoding.",
  errorEngine: "The compressor’s engine failed to load — check your connection and reload the page.",
  stop: "Stop",
  stoppedNote: "Stopped. Your file is still chosen — adjust the settings and run it again.",
  receiptExact: "Exact: {bytes}",
  unitMb: "MB",
  lastChecked: "Last checked {date}",
  lastUpdated: "Last updated {date}",

  // Closing action
  closingCta: "Compress another video now",

  // Pricing (free-first launch: no checkout exists yet)
  planComingSoon: "Coming soon",
  pricingSoonNote: "Payments are not open on this site yet. The paid plans below describe what is coming — sign-in and card checkout arrive with them. Until then, the free tool does one full file at a time, exactly as described.",

  // Contact form
  formEmail: "Your email",
  formEmailPh: "you@example.com",
  formMessage: "What happened?",
  formMessagePh: "What you tried, what you expected, what you saw. File details help.",
  formSend: "Send message",
  formSending: "Sending…",
  formThanks: "Thanks — your message reached us. We reply by email, usually within a couple of days.",
  formError: "The message could not be sent. Check your connection and try again.",
  formEmailBad: "That email address does not look valid — check it and send again.",

  // Pricing page
  planPeriodMonth: "Monthly",
  planPeriodYear: "Yearly",
  planPeriodLegend: "Billing period",
  planPerMonth: "/ month",
  planPerYear: "/ year",
  planTermsMonth: "Billed monthly. Cancel anytime.",
  planTermsYear: "{monthly} a month, billed {yearly} yearly — 2 months free.",
  planFeatFile: "Compress files up to {size}",
  planFeatBatch: "{count} files in one batch",
  planStudioPresets: "Every preset you save, kept for good",
  planFeatPresets: "Save up to 20 settings presets",
  faqTitle: "Common questions",

  // Inner pages
  docKicker: "Legal",
  formTitle: "Write to us",
  closingToTool: "Compress a video now",

  // About page: the pipeline figure
  flowTitle: "How a compressed file is made — five steps, all on your device",
  flowChoose: "Choose a file",
  flowLimit: "Set the size limit",
  flowEncode: "Encoded on-device",
  flowVerify: "Size check",
  flowDownload: "Download the MP4",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.errorTooLarge, { limit: "2 GB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
