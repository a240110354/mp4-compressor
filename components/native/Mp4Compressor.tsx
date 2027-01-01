"use client";

// MP4 Compressor's browser tool — the site's product. Choose an MP4, type the
// byte budget, press Compress: lib/mp4/engine.ts probes the file, plans the
// bitrate budget and encodes with mediabunny (WebCodecs) entirely on this
// device. This component owns the states and the words only: one obvious
// action, progress in place, and the byte-verified receipt where the visitor
// is already looking. Settings changed after a result re-run the encode
// automatically (debounced), so the receipt keeps up without a second press.
// Every visitor-facing word comes from lib/ui-strings.ts via the strings prop.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Conversion } from "mediabunny";
import {
  cancelConversion,
  encodeToLimit,
  EngineLoadError,
  formatBytes,
  formatBytesExact,
  formatDuration,
  NoVideoTrackError,
  planBudget,
  probeVideo,
  UnsupportedFileError,
  type EncodeOutcome,
  type ResolutionChoice,
  type VideoMeta,
} from "../../lib/mp4/engine";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { track } from "../../lib/shipsite-events";
import { SAMPLE_OUTPUT, SAMPLE_RESULT, SAMPLE_SOURCE } from "../../lib/mp4/sample";

type Phase = "empty" | "probing" | "ready" | "working" | "result" | "error";
type ErrorCode =
  | "limit"
  | "type"
  | "load"
  | "encode"
  | "engine"
  | "browser"
  | "unreachable"
  | "over"
  | "sample";

const ERROR_ATTR: Record<ErrorCode, string> = {
  limit: "limit",
  type: "file_type",
  load: "file_read",
  encode: "encode",
  engine: "engine_load",
  browser: "browser_support",
  unreachable: "unreachable_budget",
  over: "over_bytes",
  sample: "sample_fetch",
};

type RunResult = {
  meta: VideoMeta;
  outcome: EncodeOutcome;
  url: string;
  fileName: string;
};

const settingsKey = (limitMb: string, resolution: ResolutionChoice, keepAudio: boolean) =>
  `${limitMb.trim()}|${resolution}|${keepAudio ? "keep" : "drop"}`;

const outputName = (name: string) => `${name.replace(/\.(mp4|m4v)$/i, "")}-compressed.mp4`;

export default function Mp4Compressor({ strings }: { strings: UiStrings }) {
  const t = strings;
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [limitMb, setLimitMb] = useState("10");
  const [resolution, setResolution] = useState<ResolutionChoice>("keep");
  const [keepAudio, setKeepAudio] = useState(true);
  const [phase, setPhase] = useState<Phase>("empty");
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [overMb, setOverMb] = useState(0);
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState<{ outcome: EncodeOutcome; projectedBytes: number; url: string } | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [updating, setUpdating] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const limitInputRef = useRef<HTMLInputElement | null>(null);
  const conversionRef = useRef<Conversion | null>(null);
  const runIdRef = useRef(0);
  const resultRef = useRef<RunResult | null>(null);
  const settingsRef = useRef("10|keep|keep");
  const declinedRef = useRef("");
  const previewUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    },
    [],
  );

  const plan = useMemo(
    () => (meta ? planBudget(meta, { limitMb: Number(limitMb), resolution, keepAudio }) : null),
    [meta, limitMb, resolution, keepAudio],
  );

  const limitValue = Number(limitMb);
  const limitValid = Number.isFinite(limitValue) && limitValue > 0;
  const canRun = Boolean(file);

  // One measurement helper (lib/shipsite-events.ts) reports each event only
  // when it happens. A failed task keeps the same short code the page shows.
  const failWith = (code: ErrorCode) => {
    setErrorCode(code);
    track("task_failed", { reason: code });
  };
  const dataState =
    phase === "result"
      ? "result"
      : phase === "working" || phase === "probing"
        ? "working"
        : phase === "error"
          ? "error"
          : "idle";

  const loadFile = async (chosen: File) => {
    runIdRef.current += 1;
    const pending = conversionRef.current;
    if (pending) void cancelConversion(pending);
    setFile(chosen);
    setMeta(null);
    setPreview(null);
    setResult(null);
    resultRef.current = null;
    setErrorCode(null);
    setOverMb(0);
    setProgress(0);
    setUpdating(false);
    setStopped(false);
    setPhase("probing");
    const myRun = runIdRef.current;
    try {
      const probed = await probeVideo(chosen);
      if (runIdRef.current !== myRun) return;
      setMeta(probed);
      setPhase("ready");
      track("input_valid", { bytes: chosen.size });
    } catch (probeError) {
      if (runIdRef.current !== myRun) return;
      failWith(
        probeError instanceof UnsupportedFileError
          ? "type"
          : probeError instanceof EngineLoadError
            ? "engine"
            : "load",
      );
      setPhase("error");
    }
  };

  const startRun = async (keepOld: boolean) => {
    if (!file || !meta) return;
    const currentPlan = planBudget(meta, { limitMb: Number(limitMb), resolution, keepAudio });
    if (!currentPlan.reachable) {
      failWith("unreachable");
      setPhase("error");
      return;
    }
    const myRun = (runIdRef.current += 1);
    const hadResult = Boolean(resultRef.current);
    setErrorCode(null);
    setOverMb(0);
    setProgress(0);
    setStopped(false);
    setUpdating(keepOld && hadResult);
    setPhase("working");
    // Long files get a short preview slice first; short ones are encoded whole.
    const sliceSec = meta.durationSec > 6 ? 6 : null;
    const onProgress = (p: number) => {
      if (runIdRef.current === myRun) setProgress(p);
    };
    const onConversion = (conversion: Conversion) => {
      conversionRef.current = conversion;
    };
    try {
      if (sliceSec) {
        const slice = await encodeToLimit(file, meta, currentPlan, {
          endSec: sliceSec,
          maxAttempts: 1,
          onConversion,
          onProgress,
        });
        if (runIdRef.current !== myRun) return;
        const projectedBytes = Math.round((slice.bytes * meta.durationSec) / Math.max(sliceSec, 0.1));
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        const url = URL.createObjectURL(slice.blob);
        previewUrlRef.current = url;
        setPreview({ outcome: slice, projectedBytes, url });
        setProgress(0);
      }
      const outcome = await encodeToLimit(file, meta, currentPlan, { onConversion, onProgress });
      if (runIdRef.current !== myRun) return;
      const limitBytes = Number(limitMb) * 1024 * 1024;
      if (outcome.bytes > limitBytes) {
        setOverMb(Math.round(((outcome.bytes - limitBytes) / 1_000_000) * 10) / 10);
        failWith("over");
        setPhase(hadResult && keepOld ? "result" : "error");
        return;
      }
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      const url = URL.createObjectURL(outcome.blob);
      resultUrlRef.current = url;
      const runResult: RunResult = { meta, outcome, url, fileName: outputName(file.name) };
      resultRef.current = runResult;
      settingsRef.current = settingsKey(limitMb, resolution, keepAudio);
      declinedRef.current = "";
      setResult(runResult);
      setPreview(null);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setUpdating(false);
      setPhase("result");
    } catch (runError) {
      if (runIdRef.current !== myRun) return;
      setUpdating(false);
      if ((runError as Error | null)?.name === "ConversionCanceledError") {
        declinedRef.current = keepOld ? settingsKey(limitMb, resolution, keepAudio) : "";
        setStopped(true);
        setPhase(resultRef.current ? "result" : "ready");
        return;
      }
      const runCode = runError instanceof EngineLoadError ? "engine" : "encode";
      failWith(runCode);
      setPhase(hadResult && keepOld ? "result" : "error");
    }
  };
  const startRunRef = useRef<(keepOld: boolean) => Promise<void>>(async () => {});
  startRunRef.current = startRun;

  // P28: after a result exists, a settings change re-runs the encode on its
  // own (debounced), so the receipt follows the settings without a re-submit.
  useEffect(() => {
    const key = settingsKey(limitMb, resolution, keepAudio);
    if (phase !== "result" || !resultRef.current || key === settingsRef.current || key === declinedRef.current) return;
    const timer = window.setTimeout(() => {
      void startRunRef.current(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [limitMb, resolution, keepAudio, phase]);

  const onPrimary = () => {
    setStopped(false);
    if (!file) {
      fileInputRef.current?.focus();
      return;
    }
    if (!limitValid) {
      failWith("limit");
      setPhase("error");
      return;
    }
    if (typeof window !== "undefined" && !("VideoEncoder" in window)) {
      failWith("browser");
      setPhase("error");
      return;
    }
    // The visitor pressed Compress with a valid target size: one event.
    track("limit_confirmed", { limit: Number(limitMb) });
    void startRun(false);
  };

  const onStop = () => {
    const conversion = conversionRef.current;
    if (conversion) void cancelConversion(conversion);
  };

  const onRetry = () => {
    setErrorCode(null);
    if (file && meta) void startRun(false);
    else if (file) void loadFile(file);
  };

  const removeFile = () => {
    runIdRef.current += 1;
    const pending = conversionRef.current;
    if (pending) void cancelConversion(pending);
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setFile(null);
    setMeta(null);
    setResult(null);
    setPreview(null);
    resultRef.current = null;
    setErrorCode(null);
    setOverMb(0);
    setProgress(0);
    setUpdating(false);
    setStopped(false);
    setPhase("empty");
  };

  const loadSample = async () => {
    try {
      const response = await fetch(SAMPLE_SOURCE);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      // "Try this sample" reproduces the recorded receipt exactly, so it also
      // applies the byte budget the bake run used.
      if (SAMPLE_RESULT) setLimitMb(SAMPLE_RESULT.limitMb);
      await loadFile(new File([blob], "big-buck-bunny-sample.mp4", { type: "video/mp4" }));
    } catch {
      failWith("sample");
      setPhase("error");
    }
  };

  const errorText = () =>
    errorCode === "limit"
      ? t.errorLimit
      : errorCode === "type"
        ? t.errorType
        : errorCode === "load"
          ? t.errorLoad
          : errorCode === "engine"
            ? t.errorEngine
            : errorCode === "browser"
              ? t.errorBrowser
              : errorCode === "unreachable"
                ? t.resultUnreachable
                : errorCode === "over"
                  ? formatMessage(t.resultOverBytes, { mb: String(overMb) })
                  : errorCode === "sample"
                    ? t.sampleError
                    : t.errorEncode;

  const errorNode = errorCode ? (
    <div className="hx-error" role="alert">
      <p>{errorText()}</p>
      {errorCode === "encode" || errorCode === "load" || errorCode === "engine" ? (
        <button type="button" className="hx-btn" onClick={onRetry}>
          {t.retry}
        </button>
      ) : null}
    </div>
  ) : null;

  const percent = Math.min(99, Math.round(progress * 100));
  const stageWord = progress < 0.03 ? t.stageRead : progress < 0.96 ? t.stageVideo : t.stageWrite;
  const limitLabel = `${limitMb.trim()} ${t.unitMb}`;

  const estimate = (() => {
    if (!meta || !plan || !limitValid || phase === "probing") return null;
    if (!plan.reachable) return { warn: true, text: t.resultUnreachable };
    if (plan.outcome === "fits-as-is")
      return {
        warn: false,
        text: formatMessage(t.estimateFits, { size: formatBytes(meta.fileSize), limit: limitMb.trim() }),
      };
    return {
      warn: false,
      text: formatMessage(t.estimatePlan, {
        limit: limitMb.trim(),
        kbps: String(Math.round(plan.videoBitrate / 1000)),
        height: String(plan.height),
        audio:
          plan.audioBitrate > 0 ? `${Math.round(plan.audioBitrate / 1000)} kbps` : t.receiptAudioNone,
        size: formatBytes(plan.projectedBytes),
      }),
    };
  })();

  // The measured receipt, when a compression has finished.
  const out = result?.outcome ?? null;
  const limitBytes = limitValid ? Math.round(limitValue * 1024 * 1024) : 0;
  const fits = Boolean(out && limitBytes > 0 && out.bytes <= limitBytes);
  const savedPct =
    out && meta && meta.fileSize > 0 ? Math.max(0, Math.round((1 - out.bytes / meta.fileSize) * 100)) : 0;
  const videoBytes = out ? Math.round((out.videoBitrate / 8) * out.durationSec) : 0;
  const audioBytes = out && out.audioBitrate > 0 ? Math.round((out.audioBitrate / 8) * out.durationSec) : 0;
  const spendTotal = Math.max(videoBytes + audioBytes, 1);
  const spentShare = out && limitBytes > 0 ? Math.min(out.bytes, limitBytes) / limitBytes : 0;
  const videoWidth = `${Math.round(spentShare * (videoBytes / spendTotal) * 1000) / 10}%`;
  const audioWidth = `${Math.round(spentShare * (audioBytes / spendTotal) * 1000) / 10}%`;
  const audioLegend = audioBytes > 0 ? formatBytes(audioBytes) : t.receiptAudioNone;

  const cardTile = (
    <span className="hx-chip" aria-hidden="true">
      {meta && meta.videoCodec ? meta.videoCodec.toUpperCase() : "MP4"}
    </span>
  );

  const inputArea = (
    <div className="hx-inputs">
      {file ? (
        <div className="hx-file">
          {cardTile}
          <span className="hx-file-name">{file.name}</span>
          <span className="hx-file-meta">
            {meta
              ? `${formatBytes(meta.fileSize)} · ${formatDuration(meta.durationSec)} · ${meta.width}×${meta.height}`
              : t.stageRead}
          </span>
          <button type="button" className="hx-file-remove" onClick={removeFile}>
            {t.removeFile}
          </button>
        </div>
      ) : (
        <label
          className={`hx-drop${dragOver ? " is-over" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            const dropped = event.dataTransfer.files?.[0];
            if (dropped) void loadFile(dropped);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,.mp4,.m4v"
            data-tool-input="source"
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              if (chosen) void loadFile(chosen);
            }}
          />
          <span className="hx-drop-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 16V4" />
              <path d="m7 9 5-5 5 5" />
              <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
            </svg>
          </span>
          <span className="hx-drop-title">{t.dropHere}</span>
          <span className="hx-drop-browse">{t.browse}</span>
          <span className="hx-drop-note">{t.fileNote}</span>
        </label>
      )}
      <div className="hx-sample-row">
        <button
          type="button"
          className="hx-sample-btn"
          data-shipsite-sample
          disabled={Boolean(file)}
          onClick={() => void loadSample()}
        >
          {t.trySample}
        </button>
        <span className="hx-sample-note">
          {t.trySampleNote}
        </span>
      </div>
      <div className="hx-fields">
        <div className="hx-field">
          <label htmlFor="mp4-limit">{t.limitLabel}</label>
          <div className="hx-control">
            <input
              id="mp4-limit"
              ref={limitInputRef}
              className="hx-input hx-num"
              type="number"
              min="0.1"
              step="0.1"
              inputMode="decimal"
              placeholder="10"
              value={limitMb}
              data-tool-input="limit-mb"
              data-limit-input
              onChange={(event) => setLimitMb(event.target.value)}
            />
            <span className="hx-unit">{t.unitMb}</span>
          </div>
          <p className="hx-hint">{t.limitHint}</p>
          <div className="hx-quick" role="group" aria-label={t.limitLabel}>
            {[10, 20, 25].map((quick) => (
              <button
                key={quick}
                type="button"
                aria-pressed={limitMb.trim() === String(quick)}
                onClick={() => setLimitMb(String(quick))}
              >
                {quick}
              </button>
            ))}
          </div>
        </div>
        <div className="hx-field">
          <label htmlFor="mp4-resolution">{t.resolutionLabel}</label>
          <select
            id="mp4-resolution"
            className="hx-select"
            data-tool-input="resolution"
            value={resolution}
            onChange={(event) => setResolution(event.target.value as ResolutionChoice)}
          >
            <option value="keep">{t.resKeep}</option>
            <option value="1080">{t.res1080}</option>
            <option value="720">{t.res720}</option>
            <option value="480">{t.res480}</option>
          </select>
        </div>
        <div className="hx-field">
          <label htmlFor="mp4-audio">{t.audioLabel}</label>
          <select
            id="mp4-audio"
            className="hx-select"
            data-tool-input="keep-audio"
            value={keepAudio ? "keep" : "drop"}
            onChange={(event) => setKeepAudio(event.target.value === "keep")}
          >
            <option value="keep">{t.audioKeep}</option>
            <option value="drop">{t.audioDrop}</option>
          </select>
        </div>
      </div>
      {estimate ? (
        <p className="hx-estimate" data-warn={estimate.warn || undefined}>
          {estimate.text}
        </p>
      ) : null}
      <div className="capability-actions">
        <button type="button" className="primary" aria-disabled={!canRun} onClick={onPrimary}>
          {t.compress}
        </button>
        {phase === "working" ? (
          <button type="button" className="hx-btn" onClick={onStop}>
            {t.stop}
          </button>
        ) : null}
        {!file ? <span className="hx-action-hint">{t.notReadyHint}</span> : null}
        {file && !limitValid ? <span className="hx-action-hint">{t.missingLimit}</span> : null}
      </div>
      <p className="hx-privacy">{t.privacyNote}</p>
    </div>
  );

  const receiptNode =
    result && out && meta ? (
      <div className="hx-receipt-wrap">
        <div className="hx-stamp">
          <h3 className={`hx-stamp-title ${fits ? "is-fits" : "is-over"}`}>
            {fits ? t.resultTitle : formatMessage(t.resultOverBytes, { mb: String(overMb) })}
          </h3>
          <span className={`hx-badge ${fits ? "is-fits" : "is-over"}`}>
            {formatBytes(out.bytes)} / {limitLabel}
          </span>
        </div>
        <dl className="hx-receipt">
          <div>
            <dt>{t.receiptLength}</dt>
            <dd className="hx-num">{formatDuration(out.durationSec)}</dd>
          </div>
          <div>
            <dt>{t.receiptOriginal}</dt>
            <dd className="hx-num">{formatBytes(meta.fileSize)}</dd>
          </div>
          <div>
            <dt>{t.receiptCompressed}</dt>
            <dd className="hx-num">{formatBytes(out.bytes)}</dd>
          </div>
          <div>
            <dt>{t.receiptSaved}</dt>
            <dd className="hx-num">{savedPct}%</dd>
          </div>
          <div>
            <dt>{t.receiptBitrate}</dt>
            <dd className="hx-num">{Math.round(out.videoBitrate / 1000)} kbps</dd>
          </div>
          <div>
            <dt>{t.receiptAudio}</dt>
            <dd className="hx-num">{out.audioBitrate > 0 ? `${Math.round(out.audioBitrate / 1000)} kbps` : t.receiptAudioNone}</dd>
          </div>
          <div>
            <dt>{t.receiptOutput}</dt>
            <dd className="hx-num">
              {out.width}×{out.height}
            </dd>
          </div>
          <div className="is-total">
            <dt>{t.receiptCompressed}</dt>
            <dd className="hx-num">{formatMessage(t.receiptExact, { bytes: formatBytesExact(out.bytes) })}</dd>
          </div>
        </dl>
        <div className="hx-budget">
          <div className="hx-legend">
            <span>
              <i className="is-video" /> {t.receiptVideo} {formatBytes(videoBytes)}
            </span>
            <span>
              <i className="is-audio" /> {t.receiptAudio} {audioLegend}
            </span>
          </div>
          <div
            className="hx-budget-bar"
            role="img"
            aria-label={`${t.receiptVideo} ${formatBytes(videoBytes)}, ${t.receiptAudio} ${audioLegend}`}
          >
            <i className="is-video" style={{ width: videoWidth }} />
            <i className="is-audio" style={{ width: audioWidth }} />
          </div>
          <div className="hx-budget-scale hx-num">
            <span>0</span>
            <span>{limitLabel}</span>
          </div>
        </div>
        <video className="hx-video" src={result.url} controls preload="metadata" playsInline />
        <div className="hx-download-row">
          <a className="hx-btn" href={result.url} download={result.fileName}>
            {t.downloadMp4}
          </a>
          <span className="hx-measured">{t.downloadHint}</span>
        </div>
        {phase === "result" ? errorNode : null}
      </div>
    ) : null;

  const previewNode =
    !result && preview ? (
      <div className="hx-receipt-wrap" data-shipsite-sample="preview">
        <p className="hx-sample-note">
          <strong className="hx-badge">{t.sampleTag}</strong> {t.sampleNote}
        </p>
        <video className="hx-video" src={preview.url} controls preload="metadata" playsInline />
        <dl className="hx-receipt">
          <div>
            <dt>{t.receiptLength}</dt>
            <dd className="hx-num">{formatDuration(preview.outcome.durationSec)}</dd>
          </div>
          <div>
            <dt>{t.receiptTarget}</dt>
            <dd className="hx-num">{limitLabel}</dd>
          </div>
          <div>
            <dt>{t.receiptCompressed}</dt>
            <dd className="hx-num">{formatBytes(preview.projectedBytes)}</dd>
          </div>
        </dl>
      </div>
    ) : null;

  const outputArea = (
    <div className="hx-output" data-state={dataState}>
      <div data-tool-output>
        {phase === "probing" ? (
          <p className="hx-stage">
            <span>{t.stageRead}</span>
          </p>
        ) : null}
        {phase === "empty" || (phase === "ready" && !result && !preview) ? (
          <p className="hx-empty-line">{stopped ? t.stoppedNote : t.emptyOutput}</p>
        ) : null}
        {previewNode}
        {receiptNode}
        {phase === "working" ? (
          <div className="hx-stage">
            <p>{updating ? t.updating : stageWord}</p>
            <div className="hx-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
              <i style={{ width: `${percent}%` }} />
            </div>
            <span className="hx-num">{percent}%</span>
          </div>
        ) : null}
        {phase === "error" ? errorNode : null}
      </div>
    </div>
  );

  return (
    <>
      <section
        className="hx-tool"
        data-capability="mp4-size-compressor"
        data-operation="tool-spec"
        data-state={dataState}
        data-error={errorCode ? ERROR_ATTR[errorCode] : undefined}
      >
        {inputArea}
        {outputArea}
      </section>
      <SampleBlock strings={t} busy={Boolean(file)} onTry={() => void loadSample()} />
    </>
  );
}

/** The labeled worked sample under the deck: the original clip and the
 *  matching output, both produced by this very tool, with a button that loads
 *  the same input locally. Hidden until the bake run has recorded real
 *  numbers, so the page never shows a result that nothing produced. */
function SampleBlock({ strings, busy, onTry }: { strings: UiStrings; busy: boolean; onTry: () => void }) {
  const t = strings;
  const sample = SAMPLE_RESULT;
  if (!sample) return null;
  return (
    <section className="hx-sample" data-shipsite-sample aria-label={t.sampleBadge}>
      <div className="hx-sample-grid">
        <figure data-shipsite-before>
          <figcaption>
            <span className="hx-badge">{t.sampleBadge}</span> {t.beforeWord} · {formatBytes(sample.beforeBytes)}
          </figcaption>
          <video src={SAMPLE_SOURCE} controls preload="metadata" playsInline />
        </figure>
        <figure data-shipsite-result>
          <figcaption>
            {t.resultWord} · {formatBytes(sample.afterBytes)}
          </figcaption>
          <video src={SAMPLE_OUTPUT} controls preload="metadata" playsInline />
          <dl className="hx-receipt">
            <div>
              <dt>{t.receiptLength}</dt>
              <dd className="hx-num">{formatDuration(sample.durationSec)}</dd>
            </div>
            <div>
              <dt>{t.receiptTarget}</dt>
              <dd className="hx-num">
                {sample.limitMb} {t.unitMb}
              </dd>
            </div>
            <div>
              <dt>{t.receiptSaved}</dt>
              <dd className="hx-num">{sample.savedPct}%</dd>
            </div>
            <div className="is-total">
              <dt>{t.receiptCompressed}</dt>
              <dd className="hx-num">{formatMessage(t.receiptExact, { bytes: sample.exactAfter })}</dd>
            </div>
          </dl>
        </figure>
      </div>
      <div className="hx-sample-foot">
        <button type="button" className="hx-btn" data-shipsite-try disabled={busy} onClick={onTry}>
          {t.tryItLabel}
        </button>
        <small>{t.sampleCredit}</small>
      </div>
    </section>
  );
}
