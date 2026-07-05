import { useEffect, useState } from 'react';
import { api, type LlmProviderCard, type LlmTestResult } from '../api.js';
import * as ui from '../ui.js';

/**
 * AI Model -> LLM Settings: choose the brain behind every form conversation.
 * Same marketplace pattern as speech — cards for each connection, including
 * "Custom / self-hosted" for any OpenAI-compatible endpoint, and plugin-
 * registered vendors via the 'llm.providers' filter.
 */
export function LlmSettings() {
  const [providers, setProviders] = useState<LlmProviderCard[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [busy, setBusy] = useState('');
  const [testing, setTesting] = useState('');
  const [notice, setNotice] = useState<{ id: string; text: string; error?: boolean } | null>(null);
  const [testResults, setTestResults] = useState<Record<string, LlmTestResult>>({});

  async function load() {
    const all = await api.getLlmProviders();
    setProviders(all);
    setDrafts(Object.fromEntries(all.map((p) => [p.id, { ...p.config }])));
  }

  useEffect(() => {
    load();
  }, []);

  async function activate(p: LlmProviderCard) {
    setBusy(p.id);
    setNotice(null);
    try {
      await api.saveLlm(p.id, drafts[p.id] ?? {});
      await load();
      setNotice({ id: p.id, text: `${p.name} is now answering your forms.` });
    } catch (e) {
      setNotice({ id: p.id, text: (e as Error).message, error: true });
    } finally {
      setBusy('');
    }
  }

  async function testConnection(p: LlmProviderCard) {
    setTesting(p.id);
    setTestResults((r) => {
      const next = { ...r };
      delete next[p.id];
      return next;
    });
    try {
      const result = await api.testLlm(p.id, drafts[p.id] ?? {});
      setTestResults((r) => ({ ...r, [p.id]: result }));
    } catch (e) {
      setTestResults((r) => ({ ...r, [p.id]: { ok: false, error: (e as Error).message } }));
    } finally {
      setTesting('');
    }
  }

  if (!providers) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <h1 className={ui.pageTitle}>LLM Settings</h1>
      </header>
      <p className={ui.marketplaceBlurb}>
        The model that holds the conversation and fills in the form. One choice for the whole
        instance. With an LLM connected, visitors can answer several questions at once, in any
        order, and mis-heard names or emails get read back for confirmation. Keys are stored
        server-side and never sent to visitors' browsers.
      </p>

      <div className={ui.marketplace}>
        {providers.map((p) => (
          <div key={p.id} className={ui.cx(ui.providerCard, p.active && ui.providerActive)}>
            <div className={ui.providerHead}>
              <div>
                <h3 className={ui.cardTitle}>{p.name}</h3>
                <span className={ui.vendor}>{p.vendor}</span>
              </div>
              {p.active && <span className={ui.activePill}>✓ Active</span>}
            </div>

            <div className={ui.badges}>
              {p.badges.map((b) => (
                <span key={b} className={ui.badgeClass(b)}>{b}</span>
              ))}
            </div>

            <p className={ui.providerDesc}>{p.description}</p>

            {p.configFields.length > 0 && (
              <div className={ui.providerConfig}>
                {p.configFields.map((f) => (
                  <div key={f.key}>
                    {f.type === 'checkbox' ? (
                      <div className={ui.providerRow}>
                        <label className={ui.check}>
                          <input
                            className={ui.accent}
                            type="checkbox"
                            checked={drafts[p.id]?.[f.key] === 'true'}
                            onChange={(e) =>
                              setDrafts((d) => ({
                                ...d,
                                [p.id]: { ...(d[p.id] ?? {}), [f.key]: e.target.checked ? 'true' : '' },
                              }))
                            }
                          />
                          {f.label}
                        </label>
                      </div>
                    ) : (
                      <div className={ui.providerRow}>
                        <label className={ui.providerRowLabel}>{f.label}{f.required ? ' *' : ''}</label>
                        <input
                          className={ui.cx(ui.field, ui.grow)}
                          type={f.type === 'password' ? 'password' : 'text'}
                          placeholder={
                            f.type === 'password' && p.hasSecrets
                              ? '•••••••• saved — enter to replace'
                              : f.placeholder
                          }
                          value={drafts[p.id]?.[f.key] ?? ''}
                          onChange={(e) =>
                            setDrafts((d) => ({
                              ...d,
                              [p.id]: { ...(d[p.id] ?? {}), [f.key]: e.target.value },
                            }))
                          }
                        />
                      </div>
                    )}
                    {f.hint && <p className={ui.fieldHint}>{f.hint}</p>}
                  </div>
                ))}
              </div>
            )}

            <div className={ui.providerFoot}>
              <button
                className={ui.cx(ui.btn, !p.active && ui.btnPrimary)}
                disabled={busy === p.id}
                onClick={() => activate(p)}
              >
                {busy === p.id ? 'Saving…' : p.active ? 'Save changes' : 'Use this model'}
              </button>
              <button
                className={ui.cx(ui.btn, ui.btnSmall)}
                disabled={testing === p.id}
                onClick={() => testConnection(p)}
              >
                {testing === p.id ? 'Testing…' : 'Test connection'}
              </button>
              {p.docsUrl && (
                <a className={ui.cx(ui.btn, ui.btnSmall)} href={p.docsUrl} target="_blank" rel="noreferrer">Docs ↗</a>
              )}
              {notice?.id === p.id && (
                <span className={notice.error ? ui.errorText : ui.savedNote}>{notice.text}</span>
              )}
            </div>
            {testResults[p.id] && <TestResultLine result={testResults[p.id]} />}
          </div>
        ))}
      </div>

      <p className={ui.marketplaceFooter}>
        If a connected model fails mid-conversation, Voiceform degrades gracefully to the
        scripted assistant rather than breaking the form. Plugins can add model vendors via the{' '}
        <code className={ui.codeInline}>llm.providers</code> filter.
      </p>
    </div>
  );
}

function TestResultLine({ result }: { result: LlmTestResult }) {
  if (!result.ok) {
    return <p className={ui.testResult(false)}>✕ Connection failed{result.error ? ` — ${result.error}` : ''}</p>;
  }
  return (
    <p className={ui.testResult(true)}>
      ✓ Connected in {((result.latencyMs ?? 0) / 1000).toFixed(1)}s
      {result.reply ? <> · reply: “{result.reply}”</> : null}
      {result.thinking === 'detected' && <> · <strong>thinking detected</strong> (reasoning tokens are being generated)</>}
      {result.thinking === 'none' && <> · <strong>no thinking detected</strong></>}
    </p>
  );
}
