import { useEffect, useRef } from 'react';
import type { AiPanelSettings, ChatMessage } from '@voiceform/core';
import type { Status } from '../App.js';

interface Props {
  status: Status;
  messages: ChatMessage[];
  interim: string;
  error: string;
  panel: AiPanelSettings;
  onStart: () => void;
  onMicTap: () => void;
}

/**
 * The assistant in voice mode. What it shows is theme-driven: the orb (in one
 * of several styles, or none), an optional running transcript of the session,
 * and optional captions of the assistant's spoken replies.
 */
export function VoicePanel({ status, messages, interim, error, panel, onStart, onMicTap }: Props) {
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

  if (status === 'ready') {
    return (
      <div className="vf-voice-panel">
        <div className="vf-orb-wrap">
          <button
            className={`vf-orb vf-orb-style-${panel.orb ? panel.orbStyle : 'minimal'} vf-orb-idle vf-start`}
            onClick={onStart}
            aria-label="Start"
          >
            <span className="vf-start-label">Tap to start</span>
          </button>
        </div>
        <p className="vf-caption vf-caption-muted">
          I'll ask you a few questions and fill in the form as you speak.
        </p>
      </div>
    );
  }

  return (
    <div className="vf-voice-panel">
      {panel.showTranscript && <Transcript messages={messages} interim={interim} />}

      <div className="vf-orb-wrap">
        <button
          className={`vf-orb vf-orb-style-${panel.orb ? panel.orbStyle : 'minimal'} vf-orb-${status}`}
          onClick={onMicTap}
          disabled={status === 'thinking' || status === 'done'}
          aria-label={status === 'listening' ? 'Stop listening' : 'Start speaking'}
        >
          {panel.orb && panel.orbStyle !== 'minimal' ? <Waveform status={status} /> : <MicGlyph />}
        </button>
        {status === 'listening' && <div className="vf-ring" />}
      </div>

      <div className="vf-status-label">{statusLabel(status)}</div>

      {(panel.captions || interim) && (
        <p className="vf-caption" aria-live="polite">
          {interim ? <em>“{interim}”</em> : panel.captions ? lastAssistant?.content : null}
        </p>
      )}

      {status === 'idle' && (
        <p className="vf-hint">Tap the circle and speak — or switch to chat above.</p>
      )}
      {error && <p className="vf-error-text">{error}</p>}
    </div>
  );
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
