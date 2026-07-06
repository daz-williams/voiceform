/**
 * A tiny shared bus for a *real* audio level (0..1). The speech layer publishes
 * to it while it has a tappable source — the mic stream (server STT) or the
 * synthesized TTS audio element — and the Voice Visual host reads from it,
 * preferring it over the synthetic driver. When nothing has published recently,
 * `read` returns null and the host falls back to `syntheticLevel`, so the
 * browser-`speechSynthesis` / browser-`SpeechRecognition` paths (which expose no
 * audio) still animate.
 */

let level = 0;
let activeUntil = 0;

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** How long a published sample keeps the live source "active", in ms. A little
 *  longer than the ~100ms mic poll so brief gaps don't flip back to synthetic. */
const HOLD_MS = 220;

export const liveSignal = {
  /** Publish a normalized RMS sample. */
  publish(v: number): void {
    level = v < 0 ? 0 : v > 1 ? 1 : v;
    activeUntil = now() + HOLD_MS;
  },
  /** Current live level, or null if no source has published recently.
   *  Pass the host's frame timestamp (same clock as performance.now()). */
  read(t: number): number | null {
    return t < activeUntil ? level : null;
  },
};
