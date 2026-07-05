import { useState } from 'react';
import type { FormSettings, FormTheme, VoiceForm } from '@voiceform/core';

/** Theme presets — Voiceform's answer to WordPress themes, v0.1 edition. */
const PRESETS: Record<string, Partial<FormTheme>> = {
  Midnight: { primaryColor: '#6C5CE7', backgroundColor: '#0F1117', surfaceColor: '#1A1D27', textColor: '#F2F3F7' },
  Daylight: { primaryColor: '#4F46E5', backgroundColor: '#FFFFFF', surfaceColor: '#F4F5F9', textColor: '#1A1D27' },
  Forest: { primaryColor: '#10B981', backgroundColor: '#0B1512', surfaceColor: '#15251E', textColor: '#EFFAF5' },
  Sunset: { primaryColor: '#F97316', backgroundColor: '#1C1210', surfaceColor: '#2A1B16', textColor: '#FBF3EE' },
};

export function AppearanceTab({ theme, onChange }: { theme: FormTheme; onChange: (t: FormTheme) => void }) {
  function set<K extends keyof FormTheme>(key: K, value: FormTheme[K]) {
    onChange({ ...theme, [key]: value });
  }

  return (
    <div className="settings-grid">
      <div className="card">
        <h3>Theme presets</h3>
        <div className="preset-row">
          {Object.entries(PRESETS).map(([name, p]) => (
            <button
              key={name}
              className="preset"
              style={{ background: p.backgroundColor, color: p.textColor, borderColor: p.primaryColor }}
              onClick={() => onChange({ ...theme, ...p, preset: name })}
            >
              <span className="preset-dot" style={{ background: p.primaryColor }} />
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Colors</h3>
        <div className="setting-row"><label>Primary / accent</label>
          <input type="color" value={theme.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} /></div>
        <div className="setting-row"><label>Background</label>
          <input type="color" value={theme.backgroundColor} onChange={(e) => set('backgroundColor', e.target.value)} /></div>
        <div className="setting-row"><label>Surface (panels, inputs)</label>
          <input type="color" value={theme.surfaceColor} onChange={(e) => set('surfaceColor', e.target.value)} /></div>
        <div className="setting-row"><label>Text</label>
          <input type="color" value={theme.textColor} onChange={(e) => set('textColor', e.target.value)} /></div>
      </div>

      <div className="card">
        <h3>Brand</h3>
        <div className="setting-row"><label>Logo URL</label>
          <input className="grow" placeholder="https://…/logo.svg" value={theme.logoUrl ?? ''}
            onChange={(e) => set('logoUrl', e.target.value)} /></div>
        <div className="setting-row"><label>Font family</label>
          <input className="grow" value={theme.fontFamily} onChange={(e) => set('fontFamily', e.target.value)} /></div>
        <div className="setting-row"><label>Corner radius</label>
          <input value={theme.borderRadius} onChange={(e) => set('borderRadius', e.target.value)} /></div>
      </div>
    </div>
  );
}

export function ConversationTab({ settings, onChange }: { settings: FormSettings; onChange: (s: FormSettings) => void }) {
  return (
    <div className="settings-grid">
      <div className="card">
        <h3>Input method</h3>
        <p className="muted">How visitors interact with the assistant.</p>
        <div className="setting-row">
          {(['both', 'voice', 'chat'] as const).map((m) => (
            <label key={m} className="check">
              <input type="radio" name="inputMode" checked={settings.inputMode === m}
                onChange={() => onChange({ ...settings, inputMode: m })} />
              {m === 'both' ? 'Voice + chat' : m === 'voice' ? 'Voice only' : 'Chat only'}
            </label>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Messages</h3>
        <div className="setting-col"><label>Welcome message</label>
          <textarea rows={2} value={settings.welcomeMessage}
            onChange={(e) => onChange({ ...settings, welcomeMessage: e.target.value })} /></div>
        <div className="setting-col"><label>Completion message</label>
          <textarea rows={2} value={settings.completionMessage}
            onChange={(e) => onChange({ ...settings, completionMessage: e.target.value })} /></div>
      </div>

      <div className="card">
        <h3>Voice</h3>
        <div className="setting-row"><label>Speaking rate ({settings.voice.rate.toFixed(1)}×)</label>
          <input type="range" min="0.5" max="1.6" step="0.1" value={settings.voice.rate}
            onChange={(e) => onChange({ ...settings, voice: { ...settings.voice, rate: Number(e.target.value) } })} /></div>
        <div className="setting-row"><label>Pitch ({settings.voice.pitch.toFixed(1)})</label>
          <input type="range" min="0.5" max="1.6" step="0.1" value={settings.voice.pitch}
            onChange={(e) => onChange({ ...settings, voice: { ...settings.voice, pitch: Number(e.target.value) } })} /></div>
        <p className="muted">Uses the visitor's browser voices — free and instant. Cloud voices can be added via plugins.</p>
      </div>
    </div>
  );
}

export function DestinationsTab({ settings, onChange }: { settings: FormSettings; onChange: (s: FormSettings) => void }) {
  const d = settings.destinations;
  function set(patch: Partial<FormSettings['destinations']>) {
    onChange({ ...settings, destinations: { ...d, ...patch } });
  }

  return (
    <div className="settings-grid">
      <div className="card">
        <h3>Database</h3>
        <label className="check">
          <input type="checkbox" checked disabled /> Store submissions in Voiceform's database
        </label>
        <p className="muted">Always on — view them under Submissions.</p>
      </div>

      <div className="card">
        <h3>Email notification</h3>
        <div className="setting-row"><label>Send to</label>
          <input className="grow" type="email" placeholder="you@example.com" value={d.email ?? ''}
            onChange={(e) => set({ email: e.target.value || undefined })} /></div>
        <p className="muted">Fires the <code>email.send</code> hook — install a mail plugin (SMTP, Resend, SES…) to deliver.</p>
      </div>

      <div className="card">
        <h3>Webhook</h3>
        <div className="setting-row"><label>POST to URL</label>
          <input className="grow" placeholder="https://example.com/hooks/voiceform" value={d.webhookUrl ?? ''}
            onChange={(e) => set({ webhookUrl: e.target.value || undefined })} /></div>
        <p className="muted">Every submission is POSTed as JSON — connect Zapier, n8n, Make, or your own service.</p>
      </div>
    </div>
  );
}

export function ShareTab({ form }: { form: VoiceForm }) {
  const origin = window.location.origin;
  const link = `${origin}/f/${form.id}`;
  const embed = `<script src="${origin}/widget/voiceform.js" defer></script>\n<div data-voiceform="${form.id}" style="height: 640px;"></div>`;
  const iframe = `<iframe src="${link}" style="width: 100%; height: 640px; border: 0;"></iframe>`;

  return (
    <div className="settings-grid">
      <CopyCard title="Public link" hint="Share this URL anywhere." value={link} />
      <CopyCard title="Embed on any website" hint="One script tag — the same way you'd embed analytics. Works on plain HTML, WordPress, Webflow, React, anything." value={embed} multiline />
      <CopyCard title="Iframe" hint="For sites that don't allow custom scripts." value={iframe} multiline />
    </div>
  );
}

function CopyCard({ title, hint, value, multiline }: { title: string; hint: string; value: string; multiline?: boolean }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }
  return (
    <div className="card">
      <h3>{title}</h3>
      <p className="muted">{hint}</p>
      {multiline ? <pre className="code">{value}</pre> : <code className="code">{value}</code>}
      <button className="btn small" onClick={copy}>{copied ? 'Copied ✓' : 'Copy'}</button>
    </div>
  );
}
