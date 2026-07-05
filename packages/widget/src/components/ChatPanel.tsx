import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '@voiceform/core';
import type { Status } from '../App.js';

interface Props {
  status: Status;
  messages: ChatMessage[];
  error: string;
  started: boolean;
  onSend: (text: string) => void;
  onStart: () => void;
}

/** Classic chat fallback: user/assistant bubbles plus a text input. */
export function ChatPanel({ status, messages, error, started, onSend, onStart }: Props) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, status]);

  function send() {
    const text = draft.trim();
    if (!text || status === 'thinking' || status === 'done') return;
    setDraft('');
    onSend(text);
  }

  if (!started) {
    return (
      <div className="vf-chat-panel vf-center">
        <button className="vf-chat-start" onClick={onStart}>
          Start the conversation
        </button>
      </div>
    );
  }

  return (
    <div className="vf-chat-panel">
      <div className="vf-chat-scroll" ref={scrollRef}>
        {messages.map((m, i) => (
          <div key={i} className={`vf-bubble vf-bubble-${m.role}`}>
            {m.content}
          </div>
        ))}
        {status === 'thinking' && <div className="vf-bubble vf-bubble-assistant vf-typing">…</div>}
        {error && <div className="vf-error-text">{error}</div>}
      </div>
      <div className="vf-chat-input">
        <input
          value={draft}
          disabled={status === 'done'}
          placeholder={status === 'done' ? 'Form submitted ✓' : 'Type your answer…'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
        />
        <button onClick={send} disabled={status === 'thinking' || status === 'done'}>
          Send
        </button>
      </div>
    </div>
  );
}
