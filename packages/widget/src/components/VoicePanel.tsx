import { useEffect, useRef, useState } from 'react';
import type { AiPanelSettings, ChatMessage, FormTheme, VVPState } from '@voiceform/core';
import type { Status } from '../App.js';
import { resolveVisual } from '../visuals/registry.js';
import { VisualRunner } from '../visuals/runner.js';
import { toVisualTheme } from '../visuals/util.js';

interface Props {
  status: Status;
  messages: ChatMessage[];
  interim: string;
  error: string;
  panel: AiPanelSettings;
  tokens: FormTheme;
  onStart: () => void;
  onMicTap: () => void;
}

/**
 * The assistant in voice mode. What it shows is theme-driven: a Voice Visual
 * (a CSS orb in one of several styles, or a canvas visual from the gallery),
 * an optional running transcript, and optional captions.
 */
export function VoicePanel({ status, messages, interim, error, panel, tokens, onStart, onMicTap }: Props) {
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const visual = resolveVisual(panel);
  const canvas = visual.kind === 'canvas';
  // CSS-orb style id (pulse/ring/wave/minimal) for the non-canvas path.
  const cssStyle = canvas ? 'minimal' : visual.manifest.id;

  const stage = canvas ? (
    <VisualCanvas visual={visual} panel={panel} tokens={tokens} status={status} />
  ) : null;

  if (status === 'ready') {
    return (
      <div className="vf-voice-panel">
        {canvas ? (
          <button className="vf-visual-btn vf-start" onClick={onStart} aria-label="Start">
            {stage}
            <span className="vf-visual-hint">Tap to start</span>
          </button>
        ) : (
          <div className="vf-orb-wrap">
            <button
              className={`vf-orb vf-orb-style-${cssStyle} vf-orb-idle vf-start`}
              onClick={onStart}
              aria-label="Start"
            >
              <span className="vf-start-label">Tap to start</span>
            </button>
          </div>
        )}
        <p className="vf-caption vf-caption-muted">
          I'll ask you a few questions and fill in the form as you speak.
        </p>
      </div>
    );
  }

  const idle = status === 'idle';
  const busy = status === 'thinking' || status === 'done';
  const micLabel = status === 'listening' ? 'Stop listening' : 'Start speaking';

  return (
    <div className="vf-voice-panel">
      {panel.showTranscript && <Transcript messages={messages} interim={interim} />}

      {canvas ? (
        <button
          className="vf-visual-btn"
          onClick={onMicTap}
          disabled={busy}
          aria-label={micLabel}
        >
          {stage}
        </button>
      ) : (
        <div className="vf-orb-wrap">
          <button
            className={`vf-orb vf-orb-style-${cssStyle} vf-orb-${status}`}
            onClick={onMicTap}
            disabled={busy}
            aria-label={micLabel}
          >
            {panel.orb && cssStyle !== 'minimal' ? <Waveform status={status} /> : <MicGlyph />}
          </button>
          {status === 'listening' && <div className="vf-ring" />}
        </div>
      )}

      <div className="vf-status-label">{statusLabel(status)}</div>

      {(panel.captions || interim) && (
        <p className="vf-caption" aria-live="polite">
          {interim ? <em>“{interim}”</em> : panel.captions ? lastAssistant?.content : null}
        </p>
      )}

      {idle && <p className="vf-hint">Tap the circle and speak — or switch to chat above.</p>}
      {error && <p className="vf-error-text">{error}</p>}
    </div>
  );
}

/** Map the widget's fine-grained status to the four VVP states. */
function statusToState(status: Status): VVPState {
  switch (status) {
    case 'listening':
      return 'listening';
    case 'thinking':
      return 'thinking';
    case 'speaking':
      return 'speaking';
    default:
      return 'idle';
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Mounts a canvas Voice Visual and keeps its host loop fed with state/theme. */
function VisualCanvas({
  visual,
  panel,
  tokens,
  status,
}: {
  visual: ReturnType<typeof resolveVisual>;
  panel: AiPanelSettings;
  tokens: FormTheme;
  status: Status;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const runnerRef = useRef<VisualRunner | null>(null);
  const reduced = usePrefersReducedMotion();
  const state = statusToState(status);
  const theme = toVisualTheme(tokens);
  const settings = panel.visualSettings ?? {};
  const settingsKey = JSON.stringify(settings);

  // Mount / remount only when the visual or motion preference changes.
  useEffect(() => {
    if (!ref.current) return;
    const runner = new VisualRunner(ref.current, {
      visual,
      settings: panel.visualSettings ?? {},
      theme: toVisualTheme(tokens),
      state: statusToState(status),
      reducedMotion: reduced,
    });
    runnerRef.current = runner;
    const ro = new ResizeObserver(() => runner.resize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      runner.destroy();
      runnerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visual.manifest.id, reduced]);

  useEffect(() => {
    runnerRef.current?.setState(state);
  }, [state]);
  useEffect(() => {
    runnerRef.current?.setTheme(theme);
  }, [theme.accent, theme.surface, theme.text, theme.isDark]);
  useEffect(() => {
    runnerRef.current?.setSettings(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsKey]);

  return <canvas ref={ref} className="vf-visual-canvas" aria-hidden="true" />;
}

/** Session history above the orb — the "chat history" toggle in themes. */
function Transcript({ messages, interim }: { messages: ChatMessage[]; interim: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' });
  }, [messages, interim]);
  if (!messages.length) return null;
  return (
    <div className="vf-voice-transcript" ref={ref}>
      {messages.map((m, i) => (
        <div key={i} className={`vf-bubble vf-bubble-${m.role}`}>
          {m.content}
        </div>
      ))}
    </div>
  );
}

function statusLabel(status: Status): string {
  switch (status) {
    case 'listening':
      return 'Listening…';
    case 'speaking':
      return 'Speaking';
    case 'thinking':
      return 'Thinking…';
    case 'done':
      return 'All done ✓';
    default:
      return 'Paused';
  }
}

/** Five bars that dance while speaking/listening — pure CSS animation. */
function Waveform({ status }: { status: Status }) {
  const active = status === 'speaking' || status === 'listening';
  return (
    <div className={`vf-wave ${active ? 'vf-wave-on' : ''} ${status === 'thinking' ? 'vf-wave-think' : ''}`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} style={{ animationDelay: `${i * 0.12}s` }} />
      ))}
    </div>
  );
}

/** Simple mic glyph for the minimal / orb-less style. */
function MicGlyph() {
  return (
    <svg className="vf-mic" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z"
      />
    </svg>
  );
}
