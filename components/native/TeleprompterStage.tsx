"use client";
// The teleprompter itself: paste a script, set the pace, read it off the stage.
// Every state a reader meets lives here — empty, counting down, running, paused —
// and the script, the settings and the position survive a reload in localStorage.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Section, ToolFrame, Fields, Field, PrimaryAction } from "@/components/Layout";
import { uiStringsFor, formatMessage, type UiStrings } from "@/lib/ui-strings";
import { capabilityRunners, teleprompterStage } from "@/lib/capabilities";
import { track } from "@/lib/shipsite-events";

export type PrompterState = "empty" | "reading" | "paused";

const STORAGE_KEY = "fotp.script.v1";
const WPM_MIN = 60;
const WPM_MAX = 300;
const WPM_DEFAULT = 150;
const MIRROR_ID = "mirror-prompter";

/** Words a script holds: whitespace splits, an empty script has none. */
export function countWords(script: string): number {
  const trimmed = script.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** The read time of a script at a pace, as mm:ss — round the last second up. */
export function readTimeSeconds(words: number, wpm: number): number {
  if (words <= 0 || wpm <= 0) return 0;
  return Math.ceil((words / wpm) * 60);
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** One word per line, so the stage can light the word being read. */
function splitWords(script: string): string[] {
  const trimmed = script.trim();
  if (!trimmed) return [];
  return trimmed.split(/\s+/);
}

export type TeleprompterStageProps = {
  /** The site's own words, resolved for the page's language. */
  t: UiStrings;
  /** The language code the page was served in (used for nothing but the copy). */
  language: string;
  /** The one headline line above the tool. */
  title?: string;
  /** One short sentence under the headline, before the tool. */
  intro?: string;
};

/**
 * The working tool. The script field and the pace sit in the frame; the stage
 * below the controls is where the words scroll, with a focus band at the line
 * being read.
 */
export default function TeleprompterStage({ t, language, title, intro }: TeleprompterStageProps) {
  const [script, setScript] = useState("");
  const [wpm, setWpm] = useState<number>(WPM_DEFAULT);
  const [mirror, setMirror] = useState(false);
  const [countdown, setCountdown] = useState<number>(0);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [recording, setRecording] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordUrl, setRecordUrl] = useState<string | null>(null);
  const [recordFileName, setRecordFileName] = useState("teleprompter-recording.webm");
  const [recordError, setRecordError] = useState<string | null>(null);
  const [status, setStatus] = useState<PrompterState>("empty");
  const [counting, setCounting] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [stageError, setStageError] = useState<string | null>(null);
  /* A read that reached the last word invites a word of feedback. */
  const [readDone, setReadDone] = useState(false);
  /* One "got a result" report per attempt: the first of delivery, pause or finish. */
  const resultSentRef = useRef(false);
  const reportResult = useCallback((outcome: string) => {
    if (resultSentRef.current) return;
    resultSentRef.current = true;
    track("task_complete", { tool: "teleprompter-stage", outcome });
  }, []);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const camVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const countdownTimerRef = useRef<number | null>(null);
  const countdownValueRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const recordOwnedTracksRef = useRef<MediaStreamTrack[]>([]);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartedRef = useRef(0);
  const recordUrlRef = useRef<string | null>(null);

  const words = useMemo(() => splitWords(script), [script]);
  const runStats = capabilityRunners.read(script, wpm);
  const wordCount = runStats.wordCount;
  const totalSeconds = useMemo(() => readTimeSeconds(wordCount, wpm), [wordCount, wpm]);
  const hasScript = wordCount > 0;
  const position = totalSeconds > 0 ? Math.min(elapsed / totalSeconds, 1) : 0;
  const currentWordIndex = hasScript
    ? Math.min(Math.floor(position * wordCount), wordCount - 1)
    : 0;
  const ready = hasScript && status !== "reading" && counting === null;

  const canResume = status === "paused" && hasScript && elapsed < totalSeconds;
  const primaryLabel = (() => {
    if (counting !== null) return t.toolCountdownStart.replace("{seconds}", String(counting));
    if (status === "reading") return t.toolPause;
    if (canResume) return t.toolResume;
    if (!hasScript) return t.toolStartEmpty;
    return t.toolStart;
  })();

  /* ── Persistence: the script and the settings come back after a reload ───── */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as {
          script?: string;
          wpm?: number;
          mirror?: boolean;
          countdown?: number;
          camera?: boolean;
        };
        if (typeof saved.script === "string") setScript(saved.script);
        if (typeof saved.wpm === "number" && saved.wpm >= WPM_MIN && saved.wpm <= WPM_MAX) {
          setWpm(saved.wpm);
        }
        if (typeof saved.mirror === "boolean") setMirror(saved.mirror);
        if (typeof saved.countdown === "number") setCountdown(saved.countdown);
        if (typeof saved.camera === "boolean") setCameraOn(saved.camera);
      }
    } catch {
      /* a blocked or corrupt store must not stop the tool */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ script, wpm, mirror, countdown, camera: cameraOn }),
      );
    } catch {
      /* storage full or blocked: the session keeps working */
    }
  }, [hydrated, script, wpm, mirror, countdown, cameraOn]);

  /* ── The reading loop: one frame a tick advances the elapsed time ─────────── */
  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const tick = useCallback(
    (now: number) => {
      const last = lastFrameRef.current;
      lastFrameRef.current = now;
      if (last) setElapsed((previous) => previous + (now - last) / 1000);
      rafRef.current = window.requestAnimationFrame(tick);
    },
    [],
  );

  const beginLoop = useCallback(() => {
    stopLoop();
    lastFrameRef.current = 0;
    if (window.matchMedia("(max-width: 1024px)").matches) {
      document.getElementById("prompter-start")?.scrollIntoView({ block: "start", behavior: "instant" });
    }
    rafRef.current = window.requestAnimationFrame(tick);
  }, [stopLoop, tick]);

  /* ── Camera: an optional face cam the reader can switch on ────────────────── */
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((trackItem) => trackItem.stop());
    streamRef.current = null;
    if (camVideoRef.current) camVideoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t.toolCameraError);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setCameraError(null);
      const video = camVideoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
    } catch {
      setCameraError(t.toolCameraError);
    }
  }, [t.toolCameraError]);

  /* ── The countdown: accurate interval-free timeout chain, always cleaned up ── */
  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearTimeout(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const finishCountdown = useCallback((resetPosition: boolean) => {
    countdownTimerRef.current = null;
    setCounting(null);
    if (resetPosition) setElapsed(0);
    setStatus("reading");
    track("task_start", { tool: "teleprompter-stage", method: "read" });
    beginLoop();
  }, [beginLoop, track]);

  const beginCountdown = useCallback(
    (from: number, resetPosition: boolean) => {
      clearCountdown();
      setCounting(from);
      countdownValueRef.current = from;
      const step = (value: number) => {
        countdownTimerRef.current = window.setTimeout(() => {
          if (value <= 1) {
            finishCountdown(resetPosition);
            return;
          }
          const next = value - 1;
          countdownValueRef.current = next;
          setCounting(next);
          step(next);
        }, 1000);
      };
      step(from);
    },
    [clearCountdown, finishCountdown],
  );

  const handlePrimary = useCallback(() => {
    if (counting !== null) {
      clearCountdown();
      setCounting(null);
      return;
    }
    if (status === "reading") {
      setStatus("paused");
      stopLoop();
      reportResult("paused");
      return;
    }
    if (!hasScript) {
      document.getElementById("prompter-script")?.focus();
      setStageError(t.toolErrorEmpty);
      return;
    }
    setStageError(null);
    if (countdown > 0 && !canResume) {
      beginCountdown(countdown, true);
    } else {
      if (!canResume) setElapsed(0);
      setStatus("reading");
      track("task_start", { tool: "teleprompter-stage", method: "read" });
      beginLoop();
    }
  }, [beginCountdown, beginLoop, canResume, clearCountdown, counting, countdown, hasScript, status, stopLoop, t.toolErrorEmpty, track]);

  const seekTo = useCallback(
    (seconds: number) => {
      if (!hasScript || counting !== null) return;
      const next = Math.min(totalSeconds, Math.max(0, seconds));
      setElapsed(next);
      if (next < totalSeconds) setReadDone(false);
      if (status === "empty") setStatus("paused");
    },
    [hasScript, counting, totalSeconds, status],
  );

  const handleStop = useCallback(() => {
    clearCountdown();
    stopLoop();
    setStatus("empty");
    setCounting(null);
    setElapsed(0);
    resultSentRef.current = false;
    setReadDone(false);
  }, [clearCountdown, stopLoop]);

  /* The worked example further down the page loads itself into the tool. */
  useEffect(() => {
    const load = (event: Event) => {
      const detail = (event as CustomEvent<{ script?: string; wpm?: number }>).detail;
      if (!detail) return;
      if (typeof detail.script === "string") setScript(detail.script);
      if (typeof detail.wpm === "number") {
        setWpm(Math.max(WPM_MIN, Math.min(WPM_MAX, Math.round(detail.wpm))));
      }
      handleStop();
      setStageError(null);
    };
    window.addEventListener("fotp:load-example", load);
    return () => window.removeEventListener("fotp:load-example", load);
  }, [handleStop]);

  /* Space plays or pauses outside editing controls. Arrow shortcuts move five seconds. */
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (counting !== null || event.defaultPrevented || event.nativeEvent.isComposing ||
          event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof Element) {
        if (event.target.closest("input, textarea, select, summary, a, [contenteditable]")) return;
        if (event.target.closest("button") && !event.key.startsWith("Arrow")) return;
      }
      if (event.key === " " || event.key === "Spacebar") {
        event.preventDefault();
        handlePrimary();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        seekTo(elapsed + 5);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        seekTo(elapsed - 5);
      }
    },
    [counting, elapsed, handlePrimary, seekTo],
  );

  /* Center the rendered line. Words have different widths and wrap on resize. */
  useEffect(() => {
    const text = scrollRef.current?.querySelector<HTMLElement>(".tp-words");
    if (!text || !hasScript) return;
    const center = () => {
      const word = text.children[status === "empty" ? 0 : currentWordIndex] as HTMLElement | undefined;
      if (word) text.style.setProperty("--tp-line", -(word.offsetTop + word.offsetHeight / 2) + "px");
    };
    center();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(center);
    observer.observe(text);
    return () => observer.disconnect();
  }, [currentWordIndex, hasScript, words, status]);

  /* When the clock passes the last word, the reading is done. */
  useEffect(() => {
    /* The result exists the moment the stage is delivering the words. */
    if (status === "reading" && elapsed > 0) reportResult("delivered");
    if (status === "reading" && totalSeconds > 0 && elapsed >= totalSeconds) {
      stopLoop();
      setElapsed(totalSeconds);
      setStatus("paused");
      reportResult("finished");
      setReadDone(true);
    }
  }, [elapsed, status, reportResult, stopLoop, totalSeconds]);

  /* ── Microphone: opt-in audio capture, released on toggle-off and unmount ── */
  const stopMic = useCallback(() => {
    micStreamRef.current?.getTracks().forEach((trackItem) => trackItem.stop());
    micStreamRef.current = null;
  }, []);

  const startMic = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setRecordError(t.toolRecordError);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setRecordError(null);
    } catch {
      setRecordError(t.toolRecordError);
    }
  }, [t.toolRecordError]);

  const releaseRecordTracks = useCallback(() => {
    recordOwnedTracksRef.current.forEach((trackItem) => {
      try { trackItem.stop(); } catch { /* already stopped */ }
    });
    recordOwnedTracksRef.current = [];
    recorderStreamRef.current = null;
    stopCamera();
    stopMic();
    setCameraOn(false);
    setMicOn(false);
  }, [stopCamera, stopMic]);

  const clearRecordTimer = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  }, []);

  const startRecording = useCallback(() => {
    setRecordError(null);
    if (typeof MediaRecorder === "undefined") {
      setRecordError(t.toolRecordError);
      return;
    }
    const sources: MediaStreamTrack[] = [];
    if (cameraOn && streamRef.current) sources.push(...streamRef.current.getVideoTracks());
    if (micOn) {
      if (micStreamRef.current) sources.push(...micStreamRef.current.getAudioTracks());
    }
    if (sources.length === 0) {
      setRecordError(t.toolRecordNeedSource);
      return;
    }
    try {
      const combined = new MediaStream(sources);
      recorderStreamRef.current = combined;
      recordOwnedTracksRef.current = sources;
      recordChunksRef.current = [];
      const mimeType = sources.some((item) => item.kind === "video")
        ? ["video/webm;codecs=vp9,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m)) || ""
        : ["audio/webm;codecs=opus", "audio/webm"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
      const recorder = mimeType ? new MediaRecorder(combined, { mimeType }) : new MediaRecorder(combined);
      recorderRef.current = recorder;
      recorder.onstart = () => {
        if (recorderRef.current !== recorder || recorder.state !== "recording") return;
        setPreparing(false);
        recordStartedRef.current = Date.now();
        recordTimerRef.current = window.setInterval(() => {
          setRecordSeconds(Math.floor((Date.now() - recordStartedRef.current) / 1000));
        }, 250);
      };
      recorder.ondataavailable = (event) => {
        if (recorderRef.current !== recorder) return;
        if (event.data && event.data.size > 0) recordChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        if (recorderRef.current !== recorder) return;
        recorderRef.current = null;
        setPreparing(false);
        clearRecordTimer();
        setRecording(false);
        const type = recorder.mimeType || mimeType || "video/webm";
        const blob = new Blob(recordChunksRef.current, { type });
        recordChunksRef.current = [];
        releaseRecordTracks();
        if (!blob.size) {
          setRecordError("No recording was captured. Try again after the camera or microphone is ready.");
          return;
        }
        if (recordUrlRef.current) URL.revokeObjectURL(recordUrlRef.current);
        const url = URL.createObjectURL(blob);
        recordUrlRef.current = url;
        setRecordUrl(url);
        setRecordFileName(type.includes("audio") ? "teleprompter-audio.webm" : "teleprompter-recording.webm");
      };
      setRecordSeconds(0);
      setPreparing(true);
      recorder.start(250);
      setRecording(true);
      track("task_start", { tool: "teleprompter-stage", method: "local_record" });
    } catch {
      recorderRef.current = null;
      setPreparing(false);
      clearRecordTimer();
      setRecording(false);
      releaseRecordTracks();
      setRecordError(t.toolRecordError);
    }
  }, [cameraOn, clearRecordTimer, micOn, releaseRecordTracks, t.toolRecordError, t.toolRecordNeedSource]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (!preparing) {
      if (recorder.state !== "inactive") recorder.stop();
      return;
    }
    recorderRef.current = null;
    recorder.onstart = recorder.onstop = recorder.ondataavailable = null;
    if (recorder.state !== "inactive") recorder.stop();
    recordChunksRef.current = [];
    clearRecordTimer();
    setPreparing(false);
    setRecording(false);
    releaseRecordTracks();
  }, [clearRecordTimer, preparing, releaseRecordTracks]);

  const discardRecording = useCallback(() => {
    if (recordUrlRef.current) URL.revokeObjectURL(recordUrlRef.current);
    recordUrlRef.current = null;
    setRecordUrl(null);
    setRecordSeconds(0);
  }, []);

  /* Release every camera, microphone, timer and object URL on unmount. */
  useEffect(() => {
    return () => {
      stopLoop();
      if (countdownTimerRef.current !== null) window.clearTimeout(countdownTimerRef.current);
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      streamRef.current?.getTracks().forEach((trackItem) => trackItem.stop());
      streamRef.current = null;
      micStreamRef.current?.getTracks().forEach((trackItem) => trackItem.stop());
      micStreamRef.current = null;
      recordOwnedTracksRef.current.forEach((trackItem) => trackItem.stop());
      recordOwnedTracksRef.current = [];
      const rec = recorderRef.current;
      if (rec && rec.state !== "inactive") {
        rec.onstart = null;
        rec.ondataavailable = null;
        rec.onstop = null;
        try { rec.stop(); } catch { /* already stopped */ }
      }
      recorderRef.current = null;
      if (recordUrlRef.current) URL.revokeObjectURL(recordUrlRef.current);
    };
  }, [stopLoop]);

  const mirrorStyle = mirror ? { transform: "scaleX(-1)" } : undefined;
  const toolState: "idle" | "working" | "result" =
    hasScript || status === "paused" ? "result" : "idle";

  const statusLine =
    counting !== null
      ? formatMessage(t.toolCountdownStart, { seconds: String(counting) })
      : status === "reading"
        ? t.toolStatusReading
        : status === "paused"
          ? t.toolStatusPaused
          : hasScript
            ? t.toolStatusReady
            : t.toolStatusEmpty;

  return (
    <Section
      className="ss-hero-tool"
      id="tool"
      aria-labelledby="tool-title"
    >
      {title ? <h1 id="tool-title">{title}</h1> : null}
      {intro ? <p className="ss-lede">{intro}</p> : null}
      {/* The tool's state, read by the site's checks on this root and the frame:
          working while it runs; success once it shows a result — the readout
          figures are computed from the script as it is typed, so a pasted
          script already has its result. */}
      <div
        data-capability={teleprompterStage.id}
        data-operation={teleprompterStage.operation}
        data-state={toolState}
      >
      <ToolFrame
        state={toolState}
        data-countdown={counting !== null ? "on" : undefined}
        data-read-state={status}
        label={t.toolFrameLabel}
      >
        <div className="tp-loop" onKeyDown={handleKeyDown}>
          <div className="ss-tool-part">
            <Field label={t.toolScriptLabel} htmlFor="prompter-script">
              <textarea
                id="prompter-script"
                data-tool-input="script"
                name="script"
                value={script}
                onChange={(event) => {
                  if (counting !== null || status !== "empty" || elapsed > 0) handleStop();
                  setScript(event.target.value);
                  if (stageError) setStageError(null);
                }}
                placeholder={t.toolScriptPlaceholder}
                rows={7}
                spellCheck={false}
                aria-invalid={stageError ? true : undefined}
              />
            </Field>
            {stageError ? (
              <p className="ss-error" role="alert">{stageError}</p>
            ) : null}

            <Fields data-columns="2">
              <Field label={t.toolWpmLabel} htmlFor="prompter-wpm" value={`${wpm} ${t.toolWpmUnit}`}>
                <input
                  id="prompter-wpm"
                  data-tool-input="wordsperminute"
                  name="wordsperminute"
                  type="number"
                  inputMode="numeric"
                  min={WPM_MIN}
                  max={WPM_MAX}
                  step={5}
                  value={wpm}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    if (Number.isFinite(next)) setWpm(Math.max(WPM_MIN, Math.min(WPM_MAX, next)));
                  }}
                />
              </Field>
            </Fields>

            <details className="ss-tool-more">
              <summary>{t.toolMoreLabel}</summary>
              <Fields data-columns="2">
                <Field label={t.toolMirrorLabel} htmlFor="prompter-mirror" value={mirror ? t.toolMirrorOn : t.toolMirrorOff}>
                  <select
                    id="prompter-mirror"
                    data-tool-input="mirror"
                    name="mirror"
                    value={mirror ? "horizontal" : "off"}
                    onChange={(event) => setMirror(event.target.value === "horizontal")}
                  >
                    <option value="off">{t.toolMirrorOff}</option>
                    <option value="horizontal">{t.toolMirrorOn}</option>
                  </select>
                </Field>
                <Field
                  label={t.toolCountdownLabel + " (" + t.toolSecondsUnit + ")"}
                  htmlFor="prompter-countdown"
                  value={`${countdown} ${t.toolSecondsUnit}`}
                >
                  <input
                    id="prompter-countdown"
                    data-tool-input="countdown"
                    name="countdown"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={10}
                    step={1}
                    value={countdown}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      if (Number.isFinite(next)) setCountdown(Math.max(0, Math.min(10, next)));
                    }}
                  />
                </Field>
                <Field label={t.toolCameraLabel} htmlFor="prompter-camera">
                  <select
                    id="prompter-camera"
                    data-tool-input="cameraoperation"
                    name="cameraoperation"
                    value={cameraOn ? "on" : "off"}
                    onChange={(event) => {
                      const next = event.target.value === "on";
                      setCameraOn(next);
                      if (next) void startCamera();
                      else stopCamera();
                    }}
                  >
                    <option value="off">Off — read only</option>
                    <option value="on">Record local video</option>
                  </select>
                  <p className="ss-hint">{t.toolCameraHint}</p>
                </Field>
              </Fields>
              <Fields data-columns="2">
                <Field label={t.toolMicLabel} htmlFor="prompter-mic">
                  <label className="ss-check">
                    <input
                      id="prompter-mic"
                      name="microphone"
                      type="checkbox"
                      checked={micOn}
                      onChange={(event) => {
                        const next = event.target.checked;
                        setMicOn(next);
                        if (next) void startMic();
                        else stopMic();
                      }}
                    />
                    <span>{t.toolMicOn}</span>
                  </label>
                </Field>
              </Fields>
            </details>

            <PrimaryAction
              id="prompter-start"
              data-jtbd-action={teleprompterStage.operation}
              onClick={handlePrimary}
              disabled={!ready && status !== "reading" && counting === null}
              aria-busy={counting !== null || status === "reading"}
            >
              {primaryLabel}
            </PrimaryAction>
            {(counting !== null || status !== "empty") && (
              <button type="button" className="ss-secondary" onClick={handleStop}>
                {t.toolStop}
              </button>
            )}
            <p className="ss-hint" role="status" aria-live="polite">
              {statusLine}
            </p>
          </div>

          {/* The stage: the words themselves, with a focus band on the line being read. */}
          <div className="tp-result" data-tool-output="teleprompter-stage">
          <div
            className="tp-stage"
            data-stage-state={status}
            data-mirrored={mirror ? "on" : undefined}
            ref={stageRef}
            tabIndex={0}
          >
            {!hasScript && <p className="tp-empty">{t.toolScriptHint}</p>}
            <div className="tp-scroll" ref={scrollRef}>
            <div className="tp-words" style={mirrorStyle}>
              {words.map((word, index) => (
                <span
                  key={`${index}-${word}`}
                  className={index === currentWordIndex && status !== "empty" ? "tp-word tp-word-now" : "tp-word"}
                >
                  {word}{index < words.length - 1 ? " " : ""}
                </span>
              ))}
            </div>
            </div>
            {hasScript && <span className="tp-band" />}
          </div>

          <div className="ss-cluster tp-readout" data-readout="on">
            {cameraOn ? <video ref={camVideoRef} className="tp-cam" muted playsInline autoPlay aria-label={t.toolCameraLabel} /> : null}
            <span className="tp-figure">
              <span className="tp-figure-label">{t.toolWords}</span>
              <strong>{wordCount}</strong>
            </span>
            <span className="tp-figure">
              <span className="tp-figure-label">{t.toolReadTime}</span>
              <strong>{formatClock(totalSeconds)}</strong>
            </span>
            <span className="tp-figure">
              <span className="tp-figure-label">{t.toolPosition}</span>
              <strong>{formatClock(elapsed)}</strong>
            </span>
            <label className="ss-seek" htmlFor="prompter-seek">
              <span className="tp-figure-label">{t.toolSeek}</span>
              <input
                id="prompter-seek"
                type="range"
                min={0}
                max={Math.max(totalSeconds, 1)}
                step={1}
                value={Math.round(elapsed)}
                disabled={totalSeconds === 0 || counting !== null}
                aria-valuetext={`${formatClock(elapsed)} / ${formatClock(totalSeconds)}`}
                onChange={(event) => seekTo(Number(event.target.value))}
              />
            </label>
          </div>

          {readDone ? (
            <p className="ss-hint tp-feedback">
              How did your read go?{" "}
              <a href="/contact/">Tell us — it shapes what we fix next.</a>
            </p>
          ) : null}

          <div className="ss-tool-part tp-record">
            <div className="ss-cluster">
              {!recording ? (
                <button type="button" className="ss-secondary" onClick={startRecording}>
                  {t.toolRecordStart}
                </button>
              ) : (
                <button type="button" className="ss-secondary" onClick={stopRecording}>
                  {preparing ? "Cancel" : `${t.toolRecordStop} (${formatClock(recordSeconds)})`}
                </button>
              )}
              {recordUrl && !recording ? (
                <>
                  <a className="ss-button" href={recordUrl} download={recordFileName}>
                    {t.toolRecordDownload}
                  </a>
                  <button type="button" className="ss-secondary" onClick={discardRecording}>
                    {t.toolRecordDiscard}
                  </button>
                </>
              ) : null}
            </div>
            <p className="ss-hint">{preparing ? "Preparing to record. Wait for the timer before speaking." : recording ? `${t.toolRecordLive} ${formatClock(recordSeconds)}` : t.toolRecordHint}</p>
            {recordError ? <p className="ss-error" role="alert">{recordError}</p> : null}
            {recordUrl && !recording ? (
              <video
                className="tp-record-preview"
                src={recordUrl}
                controls
                playsInline
                aria-label={t.toolRecordPreviewLabel}
              />
            ) : null}
          </div>
          </div>
        </div>
      </ToolFrame>
      </div>
    </Section>
  );
}
