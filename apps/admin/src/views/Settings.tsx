import { useEffect, useState } from 'react';
import { api } from '../api.js';

export function Settings() {
  const [provider, setProvider] = useState('auto');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.getSettings().then((s) => {
      setProvider((s['ai.provider'] as string) || 'auto');
      setModel((s['ai.model'] as string) || '');
      setHasKey(Boolean(s['ai.hasApiKey']));
    });
  }, []);

  async function save() {
    const payload: Record<string, string> = { 'ai.provider': provider, 'ai.model': model };
    if (apiKey) payload['ai.anthropicApiKey'] = apiKey;
    await api.saveSettings(payload);
    if (apiKey) setHasKey(true);
    setApiKey('');
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1>Settings</h1>
        <div className="header-actions">
          {saved && <span className="saved-note">Saved ✓</span>}
          <button className="btn primary" onClick={save}>Save</button>
        </div>
      </header>

      <div className="settings-grid">
        <div className="card">
          <h3>AI engine</h3>
          <p className="muted">
            Without an API key, Voiceform uses the built-in scripted assistant — it asks each
            question in order and validates answers. Add an Anthropic API key for free-flowing
            conversation: visitors can answer several questions at once, in any order, in
            natural language.
          </p>
          <div className="setting-row">
            <label className="check">
              <input type="radio" name="prov" checked={provider === 'auto'} onChange={() => setProvider('auto')} />
              Auto (use AI when a key is configured)
            </label>
            <label className="check">
              <input type="radio" name="prov" checked={provider === 'scripted'} onChange={() => setProvider('scripted')} />
              Scripted only (never call an external API)
            </label>
          </div>
        </div>

        <div className="card">
          <h3>Anthropic API key</h3>
          <div className="setting-row">
            <input
              className="grow"
              type="password"
              placeholder={hasKey ? '•••••••• (configured — enter a new key to replace)' : 'sk-ant-…'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>
          <p className="muted">
            Stored in your local database and used only server-side — never sent to the browser.
            You can also set the <code>ANTHROPIC_API_KEY</code> environment variable instead.
          </p>
          <div className="setting-row">
            <label>Model</label>
            <input className="grow" placeholder="claude-sonnet-5 (default)" value={model} onChange={(e) => setModel(e.target.value)} />
          </div>
        </div>

        <div className="card">
          <h3>Plugins</h3>
          <p className="muted">
            Drop <code>.mjs</code> files into the <code>plugins/</code> folder at the repo root
            and restart the server. Plugins hook into actions and filters — see{' '}
            <code>plugins/example-logger.mjs</code> for a working example.
          </p>
        </div>
      </div>
    </div>
  );
}
