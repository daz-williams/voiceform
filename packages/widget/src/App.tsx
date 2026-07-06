import { useEffect, useRef, useState } from 'react';
import {
  resolvePresentation,
  type ChatMessage,
  type ConverseResult,
  type Presentation,
  type PublicSpeechConfig,
  type VoiceForm,
} from '@voiceform/core';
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
  /** Prefilled values (e.g. hidden fields from query params). */
  initialValues?: Record<string, unknown>;
}

export function App({ formId, apiBase, fullPage, initialValues }: AppProps) {
  const [form, setForm] = useState<VoiceForm | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [mode, setMode] = useState<'voice' | 'chat'>('voice');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [values, setValues] = useState<Record<string, unknown>>(initialValues ?? {});
  const [interim, setInterim] = useState('');
  const [recentFields, setRecentFields] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  // Floating-chat launcher + fullscreen-chat "view answers" overlay.
  const [panelOpen, setPanelOpen] = useState(false);
  const [answersOpen, setAnswersOpen] = useState(false);
  // The admin Customizer drives the widget live via postMessage — overrides
  // the saved presentation without touching the conversation.
  const [preview, setPreview] = useState<Presentation | null>(null);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.data && e.data.type === 'voiceform:preview' && e.data.presentation) {
        setPreview(e.data.presentation as Presentation);
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const messagesRef = useRef<ChatMessage[]>([]);
  const valuesRef = useRef<Record<string, unknown>>(initialValues ?? {});
  const modeRef = useRef<'voice' | 'chat'>('voice');
  const listenRef = useRef<ListenHandle | null>(null);
  const submittedRef = useRef(false);
  const honeypotRef = useRef(''); // filled only by bots; humans never see it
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
        body: JSON.stringify({
          values: valuesRef.current,
          transcript: messagesRef.current,
          _hp: honeypotRef.current,
        }),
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

  const pres = preview ?? form.presentation ?? resolvePresentation(form);
  const { layout, aiPanel } = pres;
  // Uploaded logos are stored as /uploads/… — resolve against the Voiceform
  // server so they load when the widget is embedded on another site.
  const tokens =
    pres.tokens.logoUrl?.startsWith('/')
      ? { ...pres.tokens, logoUrl: `${apiBase}${pres.tokens.logoUrl}` }
      : pres.tokens;
  const style = {
    '--vf-primary': tokens.primaryColor,
    '--vf-bg': tokens.backgroundColor,
    '--vf-surface': tokens.surfaceColor,
    '--vf-text': tokens.textColor,
    '--vf-radius': tokens.borderRadius,
    '--vf-muted': tokens.mutedColor ?? 'color-mix(in srgb, ' + tokens.textColor + ' 60%, transparent)',
    '--vf-error': tokens.errorColor ?? '#ff7675',
    '--vf-success': tokens.successColor ?? '#55efc4',
    '--vf-orb-size': `${aiPanel.orbSize}px`,
    fontFamily: tokens.fontFamily,
    fontSize: tokens.fontSize,
  } as React.CSSProperties;

  const allowVoice = form.settings.inputMode !== 'chat' && voiceAvailable();
  const allowChat = form.settings.inputMode !== 'voice' || !voiceAvailable();
  const floating = layout.mode === 'floating-chat';
  const fullscreenChat = layout.mode === 'fullscreen-chat';

  const shellClass = [
    'vf-shell',
    `vf-layout-${layout.mode}`,
    `vf-mobile-${layout.mobile}`,
    tokens.spacing ? `vf-spacing-${tokens.spacing}` : '',
    tokens.shadow ? `vf-shadow-${tokens.shadow}` : '',
    fullPage ? 'vf-fullpage' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const assistant = (
    <div className="vf-assistant">
      {aiPanel.assistantName && <div className="vf-assistant-name">{aiPanel.assistantName}</div>}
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
          panel={aiPanel}
          tokens={tokens}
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
  );

  const formPanel = (
    <FormPanel
      form={form}
      tokens={tokens}
      values={values}
      recentFields={recentFields}
      done={status === 'done'}
      onEdit={handleFieldEdit}
      onSubmit={handleManualSubmit}
      onHoneypot={(v) => (honeypotRef.current = v)}
    />
  );

  return (
    <div className={shellClass} style={style}>
      {pres.customCss && <style>{pres.customCss}</style>}

      {fullscreenChat ? (
        <>
          {assistant}
          <button className="vf-answers-toggle" onClick={() => setAnswersOpen((o) => !o)}>
            {answersOpen ? '✕ Close' : '☰ Your answers'}
          </button>
          {answersOpen && <div className="vf-answers-overlay">{formPanel}</div>}
        </>
      ) : floating ? (
        <>
          {formPanel}
          {panelOpen && <div className="vf-float-panel">{assistant}</div>}
          <button
            className={`vf-float-launcher ${panelOpen ? 'vf-float-open' : ''}`}
            aria-label={panelOpen ? 'Close assistant' : 'Open assistant'}
            onClick={() => setPanelOpen((o) => !o)}
          >
            {panelOpen ? '✕' : '●'}
          </button>
        </>
      ) : (
        <>
          {formPanel}
          {assistant}
          {layout.mobile === 'bubble' && (
            <>
              {panelOpen && <div className="vf-float-panel vf-mobile-only">{assistant}</div>}
              <button
                className={`vf-float-launcher vf-mobile-only ${panelOpen ? 'vf-float-open' : ''}`}
                aria-label={panelOpen ? 'Close assistant' : 'Open assistant'}
                onClick={() => setPanelOpen((o) => !o)}
              >
                {panelOpen ? '✕' : '●'}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
