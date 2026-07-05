import { useEffect, useState } from 'react';
import { api, type LlmProviderCard, type LlmTestResult } from '../api.js';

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

  if (!providers) return <div className="page"><p className="muted">Loading…</p></div>;

  return (
    <div className="page">
      <header className="page-header">
        <h1>LLM Settings</h1>
      </header>
      <p className="muted marketplace-blurb">
        The model that holds the conversation and fills in the form. One choice for the whole
        instance. With an LLM connected, visitors can answer several questions at once, in any
        order, and mis-heard names or emails get read back for confirmation. Keys are stored
        server-side and never sent to visitors' browsers.
      </p>

      <div className="marketplace">
        {providers.map((p) => (
          <div key={p.id} className={`card provider-card ${p.active ? 'provider-active' : ''}`}>
            <div className="provider-head">
              <div>
                <h3>{p.name}</h3>
                <span className="vendor">{p.vendor}</span>
              </div>
              {p.active && <span className="active-pill">✓ Active</span>}
            </div>

            <div className="badges">
              {p.badges.map((b) => (
                <span key={b} className={`badge badge-${b.toLowerCase().replace(/[^a-z]+/g, '-')}`}>{b}</span>
              ))}
            </div>

            <p className="muted provider-desc">{p.description}</p>

            {p.configFields.length > 0 && (
              <div className="provider-config">
                {p.configFields.map((f) => (
                  <div key={f.key}>
                    {f.type === 'checkbox' ? (
                      <div className="setting-row">
                        <label className="check">
                          <input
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
                      <div className="setting-row">
                        <label>{f.label}{f.required ? ' *' : ''}</label>
                        <input
                          className="grow"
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
                    {f.hint && <p className="field-hint">{f.hint}</p>}
                  </div>
                ))}
              </div>
            )}

            <div className="provider-foot">
              <button
                className={`btn ${p.active ? '' : 'primary'}`}
                disabled={busy === p.id}
                onClick={() => activate(p)}
              >
                {busy === p.id ? 'Saving…' : p.active ? 'Save changes' : 'Use this model'}
              </button>
              <button
                className="btn small"
                disabled={testing === p.id}
                onClick={() => testConnection(p)}
              >
                {testing === p.id ? 'Testing…' : 'Test connection'}
              </button>
              {p.docsUrl && (
                <a className="btn small" href={p.docsUrl} target="_blank" rel="noreferrer">Docs ↗</a>
              )}
              {notice?.id === p.id && (
                <span className={notice.error ? 'error' : 'saved-note'}>{notice.text}</span>
              )}
            </div>
            {testResults[p.id] && <TestResultLine result={testResults[p.id]} />}
          </div>
        ))}
      </div>

      <p className="muted marketplace-footer">
        If a connected model fails mid-conversation, Voiceform degrades gracefully to the
        scripted assistant rather than breaking the form. Plugins can add model vendors via the{' '}
        <code>llm.providers</code> filter.
      </p>
    </div>
  );
}

function TestResultLine({ result }: { result: LlmTestResult }) {
  if (!result.ok) {
    return <p className="test-result error">✕ Connection failed{result.error ? ` — ${result.error}` : ''}</p>;
  }
  return (
    <p className="test-result ok">
      ✓ Connected in {((result.latencyMs ?? 0) / 1000).toFixed(1)}s
      {result.reply ? <> · reply: “{result.reply}”</> : null}
      {result.thinking === 'detected' && <> · <strong>thinking detected</strong> (reasoning tokens are being generated)</>}
      {result.thinking === 'none' && <> · <strong>no thinking detected</strong></>}
    </p>
  );
}
