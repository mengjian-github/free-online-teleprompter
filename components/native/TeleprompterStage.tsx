"use client";
// The teleprompter itself: paste a script, set the pace, read it off the stage.
// Every state a reader meets lives here — empty, counting down, running, paused —
// and the script, the settings and the position survive a reload in localStorage.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Section, ToolFrame, Fields, Field, PrimaryAction } from "@/components/Layout";
import { teleprompterStage } from "@/lib/capabilities";
import { uiStringsFor, formatMessage, type UiStrings } from "@/lib/ui-strings";
import { track } from "@/lib/shipsite-events";
import { OfferCard } from "@/components/Paywall";

const OFFER_ID = "prompter-result-upgrade";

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
  const [status, setStatus] = useState<PrompterState>("empty");
  const [counting, setCounting] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [stageError, setStageError] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);

  const words = useMemo(() => splitWords(script), [script]);
  const wordCount = words.length;
  const totalSeconds = useMemo(() => readTimeSeconds(wordCount, wpm), [wordCount, wpm]);
  const hasScript = wordCount > 0;
  const position = totalSeconds > 0 ? Math.min(elapsed / totalSeconds, 1) : 0;
  const currentWordIndex = hasScript
    ? Math.min(Math.floor(position * wordCount), wordCount - 1)
    : 0;
  const ready = hasScript && status !== "reading" && counting === null;

  const primaryLabel = (() => {
    if (counting !== null) return t.toolCountdownStart.replace("{seconds}", String(counting));
    if (status === "reading") return t.toolPause;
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
    rafRef.current = window.requestAnimationFrame(tick);
  }, [stopLoop, tick]);

  /* ── Camera: an optional face cam the reader can switch on ────────────────── */
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((trackItem) => trackItem.stop());
    streamRef.current = null;
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setCameraError(null);
      if (stageRef.current) {
        const video = stageRef.current.querySelector("video");
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
      }
    } catch {
      setCameraError(t.toolCameraError);
    }
  }, [t.toolCameraError]);

  useEffect(() => stopCamera, [stopCamera]);

  /* ── The countdown: "Ready — 3 — 2 — 1 — Reading" ─────────────────────────── */
  const beginCountdown = useCallback(
    (from: number) => {
      setCounting(from);
      window.setTimeout(() => {
        if (from > 1) {
          setCounting((current) => (current === from ? from - 1 : current));
          return;
        }
        setCounting(null);
        setStatus("reading");
        setElapsed(0);
        track("task_start", { tool: "teleprompter-stage", method: "read" });
        beginLoop();
      }, 1000);
    },
    [beginLoop, track],
  );

  const handlePrimary = useCallback(() => {
    if (status === "reading") {
      setStatus("paused");
      stopLoop();
      track("task_complete", { tool: "teleprompter-stage", outcome: "paused" });
      return;
    }
    if (!hasScript) {
      document.getElementById("prompter-script")?.focus();
      setStageError(t.toolErrorEmpty);
      return;
    }
    setStageError(null);
    if (countdown > 0) beginCountdown(countdown);
    else {
      setStatus("reading");
      setElapsed(0);
      track("task_start", { tool: "teleprompter-stage", method: "read" });
      beginLoop();
    }
  }, [beginCountdown, beginLoop, countdown, hasScript, status, stopLoop, t.toolErrorEmpty, track]);

  const handleStop = useCallback(() => {
    stopLoop();
    setStatus("empty");
    setCounting(null);
    setElapsed(0);
  }, [stopLoop]);

  const seekTo = useCallback(
    (nextSeconds: number) => {
      const clamped = Math.max(0, Math.min(nextSeconds, totalSeconds || 0));
      setElapsed(clamped);
      if (status === "empty") setStatus("paused");
      lastFrameRef.current = 0;
    },
    [status, totalSeconds],
  );

  /* Space plays or pauses while the tool has focus; the arrows move a second. */
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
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
    [elapsed, handlePrimary, seekTo],
  );

  /* The stage keeps its words inside the frame as the elapsed time grows. */
  useEffect(() => {
    const node = stageRef.current;
    if (!node || !hasScript) return;
    const overflow = node.scrollHeight - node.clientHeight;
    if (overflow > 0) node.scrollTop = overflow * position;
  }, [position, hasScript, words]);

  /* When the clock passes the last word, the reading is done. */
  useEffect(() => {
    if (status === "reading" && totalSeconds > 0 && elapsed >= totalSeconds) {
      stopLoop();
      setElapsed(totalSeconds);
      setStatus("paused");
      track("task_complete", { tool: "teleprompter-stage", outcome: "finished" });
    }
  }, [elapsed, status, stopLoop, totalSeconds, track]);

  const mirrorStyle = mirror ? { transform: "scaleX(-1)" } : undefined;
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
    <Section className="ss-hero-tool" id="tool" aria-labelledby="tool-title">
      {/* The one root element QA addresses: plain section, exported statically,
          so the released HTML carries both capability attributes. */}
      <section
        data-capability={teleprompterStage.id}
        data-operation={teleprompterStage.operation}
      >
      {title ? <h1 id="tool-title">{title}</h1> : null}
      {intro ? <p className="ss-lede">{intro}</p> : null}
      <ToolFrame
        state={
          counting !== null || status === "reading"
            ? "working"
            : status === "paused"
              ? "result"
              : "idle"
        }
        data-countdown={counting !== null ? "on" : undefined}
        data-read-state={status}
        label={t.toolFrameLabel}
      >
        <div onKeyDown={handleKeyDown}>
          <div className="ss-tool-part">
            <Field label={t.toolScriptLabel} htmlFor="prompter-script">
              <textarea
                id="prompter-script"
                name="script"
                value={script}
                onChange={(event) => {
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
              <Field label={t.toolMirrorLabel} htmlFor="prompter-mirror" value={mirror ? t.toolMirrorOn : t.toolMirrorOff}>
                <select
                  id="prompter-mirror"
                  name="mirror"
                  value={mirror ? "horizontal" : "off"}
                  onChange={(event) => setMirror(event.target.value === "horizontal")}
                >
                  <option value="off">{t.toolMirrorOff}</option>
                  <option value="horizontal">{t.toolMirrorOn}</option>
                </select>
              </Field>
            </Fields>

            <details className="ss-tool-more">
              <summary>{t.toolMoreLabel}</summary>
              <Fields data-columns="2">
                <Field
                  label={t.toolCountdownLabel}
                  htmlFor="prompter-countdown"
                  value={`${countdown} ${t.toolSecondsUnit}`}
                >
                  <input
                    id="prompter-countdown"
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
                  <label className="ss-check">
                    <input
                      id="prompter-camera"
                      name="cameraoperation"
                      type="checkbox"
                      checked={cameraOn}
                      onChange={(event) => {
                        const next = event.target.checked;
                        setCameraOn(next);
                        if (next) void startCamera();
                        else stopCamera();
                      }}
                    />
                    <span>{t.toolCameraOn}</span>
                  </label>
                  <p className="ss-hint">{t.toolCameraHint}</p>
                </Field>
              </Fields>
            </details>

            <PrimaryAction
              id="prompter-start"
              onClick={handlePrimary}
              disabled={!ready && status !== "reading" && counting === null}
              aria-busy={counting !== null || status === "reading"}
            >
              {primaryLabel}
            </PrimaryAction>
            {(counting !== null || status === "reading") && (
              <button type="button" className="ss-secondary" onClick={handleStop}>
                {t.toolStop}
              </button>
            )}
            <p className="ss-hint" role="status" aria-live="polite">
              {statusLine}
            </p>
          </div>

          {/* The stage: the words themselves, with a focus band on the line being read. */}
          <div
            className="tp-stage"
            data-stage-state={status}
            data-mirrored={mirror ? "on" : undefined}
            ref={stageRef}
            tabIndex={-1}
            aria-hidden="true"
          >
            <video className="tp-cam" muted playsInline autoPlay />
            <div className="tp-words" style={mirrorStyle}>
              {words.map((word, index) => (
                <span
                  key={`${index}-${word}`}
                  className={index === currentWordIndex && status !== "empty" ? "tp-word tp-word-now" : "tp-word"}
                >
                  {word}
                </span>
              ))}
            </div>
            <span className="tp-band" />
          </div>

          <div className="ss-cluster tp-readout" data-readout="on">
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
                disabled={totalSeconds === 0}
                aria-valuetext={`${formatClock(elapsed)} / ${formatClock(totalSeconds)}`}
                onChange={(event) => seekTo(Number(event.target.value))}
              />
            </label>
          </div>
        </div>
      </ToolFrame>

      {/* The result: the reading just finished, with what the entry plan adds. */}
      <OfferCard
        moment="result"
        variant="strong"
        title={t.toolOfferTitle}
        bullets={[t.toolOfferBullet1, t.toolOfferBullet2, t.toolOfferBullet3]}
        offer={{
          id: OFFER_ID,
          tierId: "prompter-pro",
          button: t.toolOfferButton,
          terms: t.toolOfferTerms,
          href: "/api/pay/checkout?plan=prompter-pro",
        }}
        experiment={{ id: "prompter-result-offer", variant: "A" }}
      />
      </section>
    </Section>
  );
}
