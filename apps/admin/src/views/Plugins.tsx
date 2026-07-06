import { useEffect, useState } from 'react';
import { api, type PluginCard } from '../api.js';
import { useModal } from '../components/Modal.js';
import * as ui from '../ui.js';

/**
 * System -> Plugins: the wp-admin plugins screen. List what's installed,
 * flip plugins on/off at runtime, edit their settings, and install new ones
 * from a URL.
 */
export function Plugins() {
  const { confirmModal } = useModal();
  const [plugins, setPlugins] = useState<PluginCard[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [busy, setBusy] = useState('');
  const [notes, setNotes] = useState<Record<string, { text: string; error?: boolean }>>({});
  const [installUrl, setInstallUrl] = useState('');
  const [installing, setInstalling] = useState(false);
  const [installError, setInstallError] = useState('');

  async function load() {
    const all = await api.listPlugins();
    setPlugins(all);
    setDrafts(Object.fromEntries(all.map((p) => [p.name, { ...p.settings }])));
  }

  useEffect(() => {
    load();
  }, []);

  async function save(p: PluginCard, enabled: boolean) {
    setBusy(p.name);
    try {
      await api.updatePlugin(p.name, enabled, drafts[p.name] ?? {});
      setNotes((n) => ({ ...n, [p.name]: { text: enabled ? 'Active ✓' : 'Deactivated' } }));
      await load();
    } catch (e) {
      setNotes((n) => ({ ...n, [p.name]: { text: (e as Error).message, error: true } }));
    } finally {
      setBusy('');
    }
  }

  async function install() {
    if (!installUrl.trim()) return;
    const ok = await confirmModal({
      title: 'Install this plugin?',
      message:
        'Installing a plugin runs its code on your server with full access. Only install plugins you trust.',
      confirmLabel: 'Install',
      danger: true,
    });
    if (!ok) return;
    setInstalling(true);
    setInstallError('');
    try {
      await api.installPlugin(installUrl.trim());
      setInstallUrl('');
      await load();
    } catch (e) {
      setInstallError((e as Error).message);
    } finally {
      setInstalling(false);
    }
  }

  if (!plugins) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <h1 className={ui.pageTitle}>Plugins</h1>
      </header>
      <p className={ui.cx(ui.muted, ui.marketplaceBlurb)}>
        Plugins extend Voiceform through the same actions and filters core uses — new
        destinations, model vendors, themes, field types, or anything else. Changes apply
        instantly, no restart. Drop <code className={ui.codeInline}>.mjs</code> files into{' '}
        <code className={ui.codeInline}>plugins/</code>, or install from a URL below.
      </p>

      <div className={ui.cards}>
        {plugins.map((p) => (
          <div key={p.name} className={ui.cx(ui.card, 'flex flex-col gap-2.5')}>
            <div className={ui.providerHead}>
              <div>
                <h3 className={ui.cardTitle}>
                  {p.name} <span className="ml-1 text-xs font-normal text-muted">v{p.version}</span>
                </h3>
                {p.description && <p className={ui.cx(ui.muted, 'm-0 text-[13px]')}>{p.description}</p>}
              </div>
              {p.enabled ? (
                <span className={ui.activePill}>✓ Active</span>
              ) : (
                <span className="whitespace-nowrap rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-bold text-muted">Inactive</span>
              )}
            </div>

            {p.error && <p className={ui.errorText}>Load error: {p.error}</p>}

            {p.settingsSchema.length > 0 && (
              <div className={ui.providerConfig}>
                {p.settingsSchema.map((f) => (
                  <div key={f.key}>
                    <div className={ui.providerRow}>
                      <label className={ui.providerRowLabel}>{f.label}</label>
                      <input
                        className={ui.cx(ui.field, ui.grow)}
                        type={f.type === 'password' ? 'password' : 'text'}
                        placeholder={f.type === 'password' && p.hasSecrets ? '•••••••• saved — enter to replace' : f.placeholder}
                        value={drafts[p.name]?.[f.key] ?? ''}
                        onChange={(e) =>
                          setDrafts((d) => ({ ...d, [p.name]: { ...(d[p.name] ?? {}), [f.key]: e.target.value } }))
                        }
                      />
                    </div>
                    {f.hint && <p className={ui.fieldHint}>{f.hint}</p>}
                  </div>
                ))}
              </div>
            )}

            <div className={ui.providerFoot}>
              <button
                className={ui.cx(ui.btn, ui.btnSmall, !p.enabled && ui.btnPrimary)}
                disabled={busy === p.name}
                onClick={() => save(p, !p.enabled)}
              >
                {busy === p.name ? '…' : p.enabled ? 'Deactivate' : 'Activate'}
              </button>
              {p.enabled && p.settingsSchema.length > 0 && (
                <button className={ui.cx(ui.btn, ui.btnSmall)} disabled={busy === p.name} onClick={() => save(p, true)}>
                  Save settings
                </button>
              )}
              {p.homepage && (
                <a className={ui.cx(ui.btn, ui.btnSmall)} href={p.homepage} target="_blank" rel="noreferrer">Docs ↗</a>
              )}
              {notes[p.name] && (
                <span className={notes[p.name].error ? ui.errorText : ui.savedNote}>{notes[p.name].text}</span>
              )}
            </div>
          </div>
        ))}
        {plugins.length === 0 && <p className={ui.muted}>No plugins installed yet.</p>}
      </div>

      <div className={ui.cx(ui.card, 'mt-6')}>
        <h3 className={ui.cardTitle}>Install from URL</h3>
        <p className={ui.cx(ui.muted, 'mb-2 text-[13px]')}>
          Paste a direct link to a plugin <code className={ui.codeInline}>.mjs</code> file (e.g. a GitHub raw URL).
          ⚠ Plugins run with full server access — only install code you trust.
        </p>
        <div className={ui.fieldRow}>
          <input
            className={ui.cx(ui.field, ui.grow)}
            placeholder="https://raw.githubusercontent.com/…/my-plugin.mjs"
            value={installUrl}
            onChange={(e) => setInstallUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && install()}
          />
          <button className={ui.cx(ui.btn, ui.btnPrimary)} disabled={installing} onClick={install}>
            {installing ? 'Installing…' : 'Install'}
          </button>
        </div>
        {installError && <p className={ui.errorText}>{installError}</p>}
        <p className={ui.cx(ui.muted, 'mt-2 text-xs')}>
          Want to write one? See <code className={ui.codeInline}>docs/PLUGINS.md</code> — a destination, theme, or
          LLM vendor is ~20 lines.
        </p>
      </div>
    </div>
  );
}
