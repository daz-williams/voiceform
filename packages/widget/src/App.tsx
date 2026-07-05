import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, ConverseResult, PublicSpeechConfig, VoiceForm } from '@voiceform/core';
import { FormPanel } from './components/FormPanel.js';
import { VoicePanel } from './components/VoicePanel.js';
import { ChatPanel } from './components/ChatPanel.js';
import {
  listen,
  recordUtterance,
  speak,
  speakServer,
  speechSupport,
  stopSpeaking,
  type ListenHandle,
} from './speech.js';

export type Status =
  | 'loading'
  | 'ready'
  | 'thinking'
  | 'speaking'
  | 'listening'
  | 'idle'
  | 'done'
  | 'error';

export interface AppProps {
  formId: string;
  apiBase: string;
  fullPage?: boolean;
}

export function App({ formId, apiBase, fullPage }: AppProps) {
  const [form, setForm] = useState<VoiceForm | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [mode, setMode] = useState<'voice' | 'chat'>('voice');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [interim, setInterim] = useState('');
  const [recentFields, setRecentFields] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');

  const messagesRef = useRef<ChatMessage[]>([]);
  const valuesRef = useRef<Record<string, unknown>>({});
  const modeRef = useRef<'voice' | 'chat'>('voice');
  const listenRef = useRef<ListenHandle | null>(null);
  const submittedRef = useRef(false);
  const support = useRef(speechSupport());
  const speechCfgRef = useRef<PublicSpeechConfig>({ stt: 'browser', tts: 'browser' });

  modeRef.current = mode;

  function voiceAvailable(): boolean {
    return speechCfgRef.current.stt === 'server' ? support.current.recording : support.current.stt;
  }

  useEffect(() => {
    Promise.all([
      fetch(`${apiBase}/api/forms/${encodeURIComponent(formId)}`).then((r) => {
        if (!r.ok) throw new Error(`Form "${formId}" not found`);
        return r.json();
      }),
      fetch(`${apiBase}/api/speech/config`)
        .then((r) => (r.ok ? r.json() : { stt: 'browser', tts: 'browser' }))
        .catch(() => ({ stt: 'browser', tts: 'browser' })),
    ])
      .then(([f, cfg]: [VoiceForm, PublicSpeechConfig]) => {
        speechCfgRef.current = cfg;
        setForm(f);
        const wantsVoice = f.settings.inputMode !== 'chat' && voiceAvailable();
        setMode(wantsVoice ? 'voice' : 'chat');
        modeRef.current = wantsVoice ? 'voice' : 'chat';
        if (wantsVoice) {
          setStatus('ready'); // wait for a tap: unlocks audio + mic permission
        } else {
          setStatus('thinking');
          void converseTurn(f, []);
        }
      })
      .catch((e: Error) => {
        setError(String(e.message ?? e));
        setStatus('error');
      });
    return () => {
      listenRef.current?.stop();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId, apiBase]);

  function pushMessage(msg: ChatMessage) {
    messagesRef.current = [...messagesRef.current, msg];
    setMessages(messagesRef.current);
  }

  function applyUpdates(updates: Record<string, unknown>) {
    if (!Object.keys(updates).length) return;
    valuesRef.current = { ...valuesRef.current, ...updates };
    setValues(valuesRef.current);
    setRecentFields(new Set(Object.keys(updates)));
    setTimeout(() => setRecentFields(new Set()), 2500);
  }

  async function converseTurn(f: VoiceForm, msgs: ChatMessage[]) {
    setStatus('thinking');
    try {
      const res = await fetch(`${apiBase}/api/forms/${encodeURIComponent(f.id)}/converse`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: msgs, values: valuesRef.current }),
      });
      if (!res.ok) throw new Error('The assistant is unavailable right now.');
      const result: ConverseResult = await res.json();

      applyUpdates(result.fieldUpdates);
      pushMessage({ role: 'assistant', content: result.reply });

      if (result.done) {
        await submit(f);
        if (modeRef.current === 'voice') {
          setStatus('speaking');
          await sayAloud(f, result.reply);
        }
        setStatus('done');
        return;
      }

      if (modeRef.current === 'voice') {
        setStatus('speaking');
        await sayAloud(f, result.reply);
        if (modeRef.current === 'voice') startListening(f);
        else setStatus('idle');
      } else {
        setStatus('idle');
      }
    } catch (e) {
      setError(String((e as Error).message ?? e));
      setStatus('idle');
    }
  }

  /** Speak a reply with the active TTS: server provider first, browser fallback. */
  async function sayAloud(f: VoiceForm, text: string): Promise<void> {
    if (speechCfgRef.current.tts === 'server') {
      const ok = await speakServer(apiBase, text);
      if (ok) return;
    }
    if (support.current.tts) await speak(text, f.settings.voice);
  }

  function startListening(f: VoiceForm) {
    if (!voiceAvailable()) return setStatus('idle');
    setInterim('');
    setStatus('listening');
    if (speechCfgRef.current.stt === 'server') {
      const lastAssistant = [...messagesRef.current].reverse().find((m) => m.role === 'assistant');
      listenRef.current = recordUtterance({
        apiBase,
        context: lastAssistant?.content,
        onFinal: (text) => {
          setInterim('');
          handleUserInput(f, text);
        },
        onEnd: () => {
          setInterim('');
          setStatus('idle'); // heard nothing — wait for a mic tap
        },
        onError: (message) => {
          setInterim('');
          setError(message);
          setStatus('idle');
        },
      });
    } else {
      listenRef.current = listen({
        onInterim: setInterim,
        onFinal: (text) => {
          setInterim('');
          handleUserInput(f, text);
        },
        onEnd: () => {
          setInterim('');
          setStatus('idle'); // heard nothing — wait for a mic tap
        },
      });
    }
  }

  function handleUserInput(f: VoiceForm, text: string) {
    setError('');
    listenRef.current?.stop();
    stopSpeaking();
    pushMessage({ role: 'user', content: text });
    void converseTurn(f, messagesRef.current);
  }

  async function submit(f: VoiceForm) {
    if (submittedRef.current) return;
    submittedRef.current = true;
    try {
      await fetch(`${apiBase}/api/forms/${encodeURIComponent(f.id)}/submissions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ values: valuesRef.current, transcript: messagesRef.current }),
      });
    } catch {
      submittedRef.current = false;
      setError('Submission could not be saved. Please try again.');
    }
  }

  function handleStart() {
    if (!form) return;
    void converseTurn(form, []);
  }

  function handleMicTap() {
    if (!form) return;
    if (status === 'listening') {
      listenRef.current?.stop();
      return;
    }
    stopSpeaking();
    startListening(form);
  }

  function switchMode(next: 'voice' | 'chat') {
    if (next === mode || !form) return;
    listenRef.current?.stop();
    stopSpeaking();
    setMode(next);
    modeRef.current = next;
    if (status === 'ready' && next === 'chat') {
      void converseTurn(form, []);
    } else if (status === 'listening' || status === 'speaking') {
      setStatus('idle');
    }
  }

  function handleFieldEdit(fieldId: string, value: unknown) {
    valuesRef.current = { ...valuesRef.current, [fieldId]: value };
    setValues(valuesRef.current);
  }

  async function handleManualSubmit() {
    if (!form) return;
    await submit(form);
    pushMessage({ role: 'assistant', content: form.settings.completionMessage });
    setStatus('done');
  }

  if (status === 'loading') {
    return <div className="vf-shell vf-center">Loading…</div>;
  }
  if (status === 'error' && !form) {
    return <div className="vf-shell vf-center vf-error-text">{error}</div>;
  }
  if (!form) return null;

  const theme = form.theme;
  const style = {
    '--vf-primary': theme.primaryColor,
    '--vf-bg': theme.backgroundColor,
    '--vf-surface': theme.surfaceColor,
    '--vf-text': theme.textColor,
    '--vf-radius': theme.borderRadius,
    fontFamily: theme.fontFamily,
  } as React.CSSProperties;

  const allowVoice = form.settings.inputMode !== 'chat' && voiceAvailable();
  const allowChat = form.settings.inputMode !== 'voice' || !voiceAvailable();

  return (
    <div className={`vf-shell ${fullPage ? 'vf-fullpage' : ''}`} style={style}>
      <FormPanel
        form={form}
        values={values}
        recentFields={recentFields}
        done={status === 'done'}
        onEdit={handleFieldEdit}
        onSubmit={handleManualSubmit}
      />
      <div className="vf-assistant">
        {(allowVoice && allowChat) && (
          <div className="vf-mode-toggle" role="tablist">
            <button
              className={mode === 'voice' ? 'vf-active' : ''}
              onClick={() => switchMode('voice')}
            >
              ● Voice
            </button>
            <button
              className={mode === 'chat' ? 'vf-active' : ''}
              onClick={() => switchMode('chat')}
            >
              ✎ Chat
            </button>
          </div>
        )}
        {mode === 'voice' ? (
          <VoicePanel
            status={status}
            messages={messages}
            interim={interim}
            error={error}
            onStart={handleStart}
            onMicTap={handleMicTap}
          />
        ) : (
          <ChatPanel
            status={status}
            messages={messages}
            error={error}
            onSend={(text) => handleUserInput(form, text)}
            onStart={handleStart}
            started={messages.length > 0}
          />
        )}
      </div>
    </div>
  );
}
