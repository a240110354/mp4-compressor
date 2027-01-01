// The labeled sample under the tool: the original clip and the matching
// compressed output, both produced by the REAL tool. The numbers below are
// recorded by the bake run (.cache/bake-sample.mjs), which drives the actual
// page in headless Chromium, compresses the bundled sample at a real limit,
// saves the output file it downloaded, and reads the receipt it rendered.
// SAMPLE_RESULT stays null (the block stays hidden) until that run fills it,
// so the page never shows numbers nothing produced.
export const SAMPLE_SOURCE = "/samples/bunny-360p-10s.mp4";
export const SAMPLE_OUTPUT = "/samples/bunny-compressed.mp4";

export type SampleReceipt = {
  beforeBytes: number;
  afterBytes: number;
  exactAfter: string;
  durationSec: number;
  width: number;
  height: number;
  limitMb: string;
  savedPct: number;
  videoKbps: number;
  audioKbps: number;
};

// Recorded by the bake run (.cache/bake-sample.mjs + .cache/probe-sample.mjs,
// 2027-01-01): the real page compressed public/samples/bunny-360p-10s.mp4 at a
// 0.5 MB limit in headless Chromium; the numbers and the offered output file
// are that run's own download, probed with mediabunny. Receipt as rendered:
// "Fits under your limit | 510 KB / 0.5 MB".
export const SAMPLE_RESULT: SampleReceipt | null = {
  beforeBytes: 991017,
  afterBytes: 509726,
  exactAfter: "509,726 bytes",
  durationSec: 10.0,
  width: 640,
  height: 360,
  limitMb: "0.5",
  savedPct: 49,
  videoKbps: 404,
  audioKbps: 0,
};
