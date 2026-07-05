import { useEffect, useState } from 'react';
import { api, type SpeechProviderCard } from '../api.js';

const COPY = {
  stt: {
    title: 'Speech to text',
    blurb:
      'How Voiceform understands what visitors say. Pick one provider — it applies to every form. ' +
      'Cloud and self-hosted providers transcribe on your server, which also makes voice work in Firefox and Safari.',
  },
  tts: {
    title: 'Text to speech',
    blurb:
      'The voice visitors hear. Browser voices are free and instant; cloud voices sound dramatically more natural.',
  },
} as const;

/**
 * The provider marketplace. Every card is a vendor connection — built-ins and
 * any providers registered by plugins via the 'speech.providers' filter.
 */
export function SpeechMarketplace({ kind }: { kind: 'stt' | 'tts' }) {
  const [providers, setProviders] = useState<SpeechProviderCard[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{ id: string; text: string; error?: boolean } | null>(null);

  async function load() {
    const all = await api.getSpeechProviders();
    setProviders(all[kind]);
    setDrafts(Object.fromEntries(all[kind].map((p) => [p.id, { ...p.config }])));
  }

  useEffect(() => {
    setProviders(null);
    setNotice(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  async function activate(p: SpeechProviderCard) {
    setBusy(p.id);
    setNotice(null);
    try {
      await api.saveSpeech(kind, p.id, drafts[p.id] ?? {});
      await load();
      setNotice({ id: p.id, text: `${p.name} is now active.` });
    } catch (e) {
      setNotice({ id: p.id, text: (e as Error).message, error: true });
    } finally {
      setBusy('');
    }
  }

  if (!providers) return <div className="page"><p className="muted">Loading…</p></div>;

  return (
    <div className="page">
      <header className="page-header">
        <h1>{COPY[kind].title}</h1>
      </header>
      <p className="muted marketplace-blurb">{COPY[kind].blurb}</p>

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
                  <div key={f.key} className="setting-row">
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
                ))}
              </div>
            )}

            <div className="provider-foot">
              <button
                className={`btn ${p.active ? '' : 'primary'}`}
                disabled={busy === p.id}
                onClick={() => activate(p)}
              >
                {busy === p.id ? 'Saving…' : p.active ? 'Save changes' : 'Use this provider'}
              </button>
              {p.docsUrl && (
                <a className="btn small" href={p.docsUrl} target="_blank" rel="noreferrer">Docs ↗</a>
              )}
              {notice?.id === p.id && (
                <span className={notice.error ? 'error' : 'saved-note'}>{notice.text}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="muted marketplace-footer">
        Vendors can add their own connection: a plugin registers a provider through the{' '}
        <code>speech.providers</code> filter and its card appears here automatically. See{' '}
        <code>docs/ARCHITECTURE.md</code>.
      </p>
    </div>
  );
}
