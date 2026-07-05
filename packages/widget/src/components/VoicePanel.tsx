import type { ChatMessage } from '@voiceform/core';
import type { Status } from '../App.js';

interface Props {
  status: Status;
  messages: ChatMessage[];
  interim: string;
  error: string;
  onStart: () => void;
  onMicTap: () => void;
}

/**
 * The right half of the split screen in voice mode: a pulsing orb with an
 * animated waveform that reacts to what the assistant is doing, the current
 * question as a caption, and a live transcript of what the visitor is saying.
 */
export function VoicePanel({ status, messages, interim, error, onStart, onMicTap }: Props) {
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

  if (status === 'ready') {
    return (
      <div className="vf-voice-panel">
        <div className="vf-orb-wrap">
          <button className="vf-orb vf-orb-idle vf-start" onClick={onStart} aria-label="Start">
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
      <div className="vf-orb-wrap">
        <button
          className={`vf-orb vf-orb-${status}`}
          onClick={onMicTap}
          disabled={status === 'thinking' || status === 'done'}
          aria-label={status === 'listening' ? 'Stop listening' : 'Start speaking'}
        >
          <Waveform status={status} />
        </button>
        {status === 'listening' && <div className="vf-ring" />}
      </div>

      <div className="vf-status-label">{statusLabel(status)}</div>

      <p className="vf-caption">{interim ? <em>“{interim}”</em> : lastAssistant?.content}</p>

      {status === 'idle' && (
        <p className="vf-hint">Tap the circle and speak — or switch to chat above.</p>
      )}
      {error && <p className="vf-error-text">{error}</p>}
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
