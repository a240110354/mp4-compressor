// The compression engine behind MP4 Compressor: probe an MP4, plan a byte
// budget from the visitor's target file size, and encode to that limit with
// mediabunny (WebCodecs) entirely in the visitor's browser. No byte of the
// video ever leaves the device. The engine is UI-free; the tool component
// (components/native/Mp4Compressor.tsx) turns its outcomes into states,
// progress and words, and catches a failed library load separately from a
// failed encode.
import type { Conversion } from "mediabunny";

export type VideoMeta = {
  fileName: string;
  fileSize: number;
  durationSec: number;
  width: number;
  height: number;
  videoCodec: string | null;
  audioCodec: string | null;
  hasAudio: boolean;
  /** Measured average bitrate of the video track, in bits per second. */
  videoBitrate: number | null;
};

export type ResolutionChoice = "keep" | "1080" | "720" | "480";

export type PlanRequest = {
  limitMb: number;
  resolution: ResolutionChoice;
  keepAudio: boolean;
};

export type CompressionPlan = {
  /** The byte ceiling the encode aims at (a touch under the typed limit). */
  targetBytes: number;
  videoBitrate: number;
  audioBitrate: number;
  width: number;
  height: number;
  /** The video track can be copied (already H.264 and already under the limit). */
  copyVideo: boolean;
  /** The audio track needs re-encoding to AAC (kept, but not AAC in the source). */
  transcodeAudio: boolean;
  keepAudio: boolean;
  projectedBytes: number;
  /** False when no bitrate budget can produce video (arithmetic, not stubbornness). */
  reachable: boolean;
  outcome: "fits-as-is" | "re-encode" | "re-encode-audio" | "too-low-budget";
};

export type EncodeOutcome = {
  bytes: number;
  durationSec: number;
  width: number;
  height: number;
  videoBitrate: number;
  audioBitrate: number;
  transcodedVideo: boolean;
  attempts: number;
  blob: Blob;
};

export type EncodeOptions = {
  /** Encode only the first `endSec` seconds (the short preview slice). */
  endSec?: number | null;
  onProgress?: (progress: number) => void;
  /** Hands the running conversion to the caller, which may cancel it. */
  onConversion?: (conversion: Conversion) => void;
  maxAttempts?: number;
};

export class EngineLoadError extends Error {
  readonly code = "engine_load_failed" as const;
}
export class UnsupportedFileError extends Error {
  readonly code = "unsupported_file" as const;
}
export class NoVideoTrackError extends Error {
  readonly code = "no_video_track" as const;
}

const MIB = 1024 * 1024;
// Aim a touch under the typed limit, so container overhead and the MB/MiB gap
// stay inside what the recipient actually checks (the page's units section).
const SAFETY = 0.985;
const AUDIO_STEPS = [128_000, 96_000, 64_000, 48_000, 32_000];
const MIN_VIDEO_BITRATE = 40_000;

type Lib = typeof import("mediabunny");
let libPromise: Promise<Lib> | null = null;

async function lib(): Promise<Lib> {
  if (!libPromise) {
    libPromise = import("mediabunny").catch((cause) => {
      libPromise = null;
      const error = new EngineLoadError("The compression library could not be loaded.");
      (error as { cause?: unknown }).cause = cause;
      throw error;
    });
  }
  return libPromise;
}

/** The tool takes MP4 files; MOV, MKV and WebM are different containers, as the page says. */
export function looksLikeMp4(file: { name: string; type: string }): boolean {
  const name = (file.name ?? "").toLowerCase();
  return name.endsWith(".mp4") || name.endsWith(".m4v") || file.type === "video/mp4";
}

export async function probeVideo(file: File): Promise<VideoMeta> {
  if (!looksLikeMp4(file)) throw new UnsupportedFileError(file.name);
  const { Input, BlobSource, ALL_FORMATS } = await lib();
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let durationSec = 0;
  try {
    const fromMetadata = await input.getDurationFromMetadata();
    durationSec = typeof fromMetadata === "number" && fromMetadata > 0 ? fromMetadata : 0;
  } catch {
    durationSec = 0;
  }
  if (!durationSec) durationSec = await input.computeDuration();
  const videoTrack = await input.getPrimaryVideoTrack();
  if (!videoTrack) throw new NoVideoTrackError(file.name);
  let videoBitrate: number | null = null;
  try {
    videoBitrate = (await videoTrack.computePacketStats(120)).averageBitrate;
  } catch {
    videoBitrate = null;
  }
  let audioCodec: string | null = null;
  let hasAudio = false;
  try {
    const audioTrack = await input.getPrimaryAudioTrack();
    hasAudio = Boolean(audioTrack);
    audioCodec = audioTrack ? String(audioTrack.codec) : null;
  } catch {
    hasAudio = false;
  }
  if (!videoBitrate) {
    // Fallback: the file's own bytes over its runtime, less a nominal audio share.
    const guess = (file.size * 8) / durationSec - (hasAudio ? 128_000 : 0);
    videoBitrate = Math.max(Math.round(guess), 64_000);
  }
  return {
    fileName: file.name,
    fileSize: file.size,
    durationSec,
    width: videoTrack.displayWidth,
    height: videoTrack.displayHeight,
    videoCodec: videoTrack.codec ? String(videoTrack.codec) : null,
    audioCodec,
    hasAudio,
    videoBitrate,
  };
}

export function planBudget(meta: VideoMeta, request: PlanRequest): CompressionPlan {
  const limitMb = Number.isFinite(request.limitMb) ? request.limitMb : 0;
  const targetBytes = Math.floor(limitMb * MIB * SAFETY);
  const duration = Math.max(meta.durationSec, 0.2);
  const totalBudgetBps = (targetBytes * 8) / duration;

  let audioBitrate = 0;
  if (request.keepAudio && meta.hasAudio) {
    // The audio track is budgeted first; under a tight limit it steps down.
    audioBitrate = AUDIO_STEPS.find((step) => step <= totalBudgetBps * 0.25) ?? AUDIO_STEPS[AUDIO_STEPS.length - 1];
  }
  let videoBitrate = Math.max(Math.round(totalBudgetBps - audioBitrate), 0);
  const reachable = videoBitrate >= MIN_VIDEO_BITRATE;

  const cap = request.resolution === "keep" ? null : Number(request.resolution);
  const sourceHeight = Math.max(meta.height || 720, 2);
  const sourceWidth = Math.max(meta.width || 1280, 2);
  let height = cap ? Math.min(sourceHeight, cap) : sourceHeight;
  height = Math.max(2, height - (height % 2));
  let width = Math.round((sourceWidth / sourceHeight) * height);
  width = Math.max(2, width - (width % 2));

  const sourceFits = meta.fileSize <= targetBytes;
  const copyVideo = meta.videoCodec === "avc" && sourceFits && reachable;
  const transcodeAudio = request.keepAudio && meta.hasAudio && meta.audioCodec !== "aac";

  let projectedBytes: number;
  let outcome: CompressionPlan["outcome"];
  if (!reachable) {
    projectedBytes = meta.fileSize;
    outcome = "too-low-budget";
  } else if (copyVideo && !transcodeAudio) {
    projectedBytes = meta.fileSize;
    outcome = "fits-as-is";
  } else {
    projectedBytes = Math.round(((videoBitrate + audioBitrate) / 8) * duration * 1.02);
    outcome = copyVideo ? "re-encode-audio" : "re-encode";
  }
  return {
    targetBytes,
    videoBitrate,
    audioBitrate,
    width,
    height,
    copyVideo,
    transcodeAudio,
    keepAudio: request.keepAudio,
    projectedBytes,
    reachable,
    outcome,
  };
}

export async function encodeToLimit(
  file: File,
  meta: VideoMeta,
  plan: CompressionPlan,
  options: EncodeOptions = {},
): Promise<EncodeOutcome> {
  const { Input, BlobSource, Output, BufferTarget, Mp4OutputFormat, Conversion, ALL_FORMATS } = await lib();
  const fullDuration = Math.max(meta.durationSec, 0.1);
  const requestedEnd = options.endSec && options.endSec > 0 ? options.endSec : null;
  const endSec = requestedEnd ? Math.min(requestedEnd, fullDuration) : null;
  const sliceCoversFile = !endSec || fullDuration - endSec < 0.25;
  const maxAttempts = options.maxAttempts ?? 3;
  const outputDuration = endSec ?? fullDuration;
  let videoBitrate = plan.videoBitrate;
  let attempt = 0;

  for (;;) {
    attempt += 1;
    // Copy the video only when the plan says the file already fits: a preview
    // slice of a re-encode must show the planned trade-off, not the source.
    const copyVideoNow = plan.outcome === "fits-as-is" && attempt === 1 && sliceCoversFile;
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target: new BufferTarget(),
    });
    const video = copyVideoNow
      ? undefined
      : {
          codec: "avc" as const,
          bitrate: videoBitrate,
          width: plan.width,
          height: plan.height,
          fit: "contain" as const,
        };
    const audio = !plan.keepAudio || !meta.hasAudio
      ? ({ discard: true } as const)
      : plan.transcodeAudio && !copyVideoNow
        ? ({ codec: "aac" as const, bitrate: Math.max(plan.audioBitrate, 32_000) } as const)
        : undefined;
    const conversion = await Conversion.init({
      input,
      output,
      ...(video ? { video } : {}),
      ...(audio ? { audio } : {}),
      ...(endSec ? { trim: { start: 0, end: endSec } } : {}),
    });
    options.onConversion?.(conversion);
    conversion.onProgress = (progress: number) => options.onProgress?.(progress);
    await conversion.execute();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error("The encoder produced no data.");
    const blob = new Blob([buffer], { type: "video/mp4" });
    const bytes = blob.size;
    if (bytes <= plan.targetBytes || attempt >= maxAttempts) {
      return {
        bytes,
        durationSec: outputDuration,
        width: copyVideoNow ? meta.width : plan.width,
        height: copyVideoNow ? meta.height : plan.height,
        videoBitrate: copyVideoNow
          ? meta.videoBitrate ?? Math.round((bytes * 8) / outputDuration)
          : videoBitrate,
        audioBitrate: plan.audioBitrate,
        transcodedVideo: !copyVideoNow,
        attempts: attempt,
        blob,
      };
    }
    // Over budget: spend fewer bytes on the picture and measure again.
    const scale = Math.min(0.94, (plan.targetBytes / bytes) * 0.92);
    videoBitrate = Math.max(Math.floor(videoBitrate * scale), MIN_VIDEO_BITRATE);
  }
}

export async function cancelConversion(conversion: Conversion): Promise<void> {
  try {
    await conversion.cancel();
  } catch {
    // A conversion that already finished cannot be canceled; nothing to do.
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const mb = bytes / 1_000_000;
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  if (mb < 10) return `${mb.toFixed(2)} MB`;
  if (mb < 100) return `${mb.toFixed(1)} MB`;
  return `${Math.round(mb)} MB`;
}

export function formatBytesExact(bytes: number): string {
  return `${Math.round(bytes).toLocaleString("en-US")} bytes`;
}

/** m:ss — the shape the receipt and the samples read ("0:02"). */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
