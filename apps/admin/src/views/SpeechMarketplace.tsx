import { useEffect, useState } from 'react';
import { api, type SpeechProviderCard } from '../api.js';
import * as ui from '../ui.js';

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

  if (!providers) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <h1 className={ui.pageTitle}>{COPY[kind].title}</h1>
      </header>
      <p className={ui.marketplaceBlurb}>{COPY[kind].blurb}</p>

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
                  <div key={f.key} className={ui.providerRow}>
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
                ))}
              </div>
            )}

            <div className={ui.providerFoot}>
              <button
                className={ui.cx(ui.btn, !p.active && ui.btnPrimary)}
                disabled={busy === p.id}
                onClick={() => activate(p)}
              >
                {busy === p.id ? 'Saving…' : p.active ? 'Save changes' : 'Use this provider'}
              </button>
              {p.docsUrl && (
                <a className={ui.cx(ui.btn, ui.btnSmall)} href={p.docsUrl} target="_blank" rel="noreferrer">Docs ↗</a>
              )}
              {notice?.id === p.id && (
                <span className={notice.error ? ui.errorText : ui.savedNote}>{notice.text}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className={ui.marketplaceFooter}>
        Vendors can add their own connection: a plugin registers a provider through the{' '}
        <code className={ui.codeInline}>speech.providers</code> filter and its card appears here automatically. See{' '}
        <code className={ui.codeInline}>docs/ARCHITECTURE.md</code>.
      </p>
    </div>
  );
}
