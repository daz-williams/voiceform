import { useEffect, useState } from 'react';
import type { FormSettings, FormTheme, VoiceForm } from '@voiceform/core';
import { api, type ThemesIndex } from '../api.js';
import type { View } from '../App.js';
import * as ui from '../ui.js';

/**
 * Appearance tab, WordPress edition: pick a first-class theme (edited in the
 * Customizer), or detach and use one-off embedded styling. The legacy color
 * controls only appear for detached forms.
 */
export function ThemeTab({
  form,
  onChange,
  onNavigate,
}: {
  form: VoiceForm;
  onChange: (patch: Partial<VoiceForm>) => void;
  onNavigate: (v: View) => void;
}) {
  const [index, setIndex] = useState<ThemesIndex | null>(null);

  useEffect(() => {
    api.listThemes().then(setIndex).catch(() => setIndex({ themes: [], starters: [], defaultThemeId: null }));
  }, []);

  const linked = index?.themes.find((t) => t.id === form.themeId);

  return (
    <div className={ui.settingsGrid}>
      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Theme</h3>
        <p className={ui.muted}>
          Themes carry the whole look — colors, fonts, layout, and the AI panel — and are
          shared across forms. Edit them in the Customizer.
        </p>
        <div className={ui.settingRow}>
          <label className={ui.settingLabel}>This form uses</label>
          <select
            className={ui.field}
            value={form.themeId ?? ''}
            // null (not undefined) so the unlink survives JSON serialisation.
            onChange={(e) => onChange({ themeId: (e.target.value || null) as any })}
          >
            <option value="">Custom (this form only)</option>
            {(index?.themes ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}{index?.defaultThemeId === t.id ? ' (default)' : ''}
              </option>
            ))}
          </select>
          {linked && (
            <button
              className={ui.cx(ui.btn, ui.btnSmall)}
              onClick={() => onNavigate({ name: 'customizer', themeId: linked.id })}
            >
              Open in Customizer →
            </button>
          )}
        </div>
        {linked && (
          <p className={ui.muted}>
            Changes made in the Customizer apply to every form using “{linked.name}”.
          </p>
        )}
      </div>

      {!form.themeId && (
        <AppearanceTab theme={form.theme} onChange={(theme) => onChange({ theme })} />
      )}
    </div>
  );
}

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
    <div className={ui.settingsGrid}>
      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Theme presets</h3>
        <div className={ui.presetRow}>
          {Object.entries(PRESETS).map(([name, p]) => (
            <button
              key={name}
              className={ui.preset}
              style={{ background: p.backgroundColor, color: p.textColor, borderColor: p.primaryColor }}
              onClick={() => onChange({ ...theme, ...p, preset: name })}
            >
              <span className={ui.presetDot} style={{ background: p.primaryColor }} />
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Colors</h3>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Primary / accent</label>
          <input className={ui.fieldColor} type="color" value={theme.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} /></div>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Background</label>
          <input className={ui.fieldColor} type="color" value={theme.backgroundColor} onChange={(e) => set('backgroundColor', e.target.value)} /></div>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Surface (panels, inputs)</label>
          <input className={ui.fieldColor} type="color" value={theme.surfaceColor} onChange={(e) => set('surfaceColor', e.target.value)} /></div>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Text</label>
          <input className={ui.fieldColor} type="color" value={theme.textColor} onChange={(e) => set('textColor', e.target.value)} /></div>
      </div>

      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Brand</h3>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Logo URL</label>
          <input className={ui.cx(ui.field, ui.grow)} placeholder="https://…/logo.svg" value={theme.logoUrl ?? ''}
            onChange={(e) => set('logoUrl', e.target.value)} /></div>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Font family</label>
          <input className={ui.cx(ui.field, ui.grow)} value={theme.fontFamily} onChange={(e) => set('fontFamily', e.target.value)} /></div>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Corner radius</label>
          <input className={ui.field} value={theme.borderRadius} onChange={(e) => set('borderRadius', e.target.value)} /></div>
      </div>
    </div>
  );
}

export function ConversationTab({ settings, onChange }: { settings: FormSettings; onChange: (s: FormSettings) => void }) {
  return (
    <div className={ui.settingsGrid}>
      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Input method</h3>
        <p className={ui.muted}>How visitors interact with the assistant.</p>
        <div className={ui.settingRow}>
          {(['both', 'voice', 'chat'] as const).map((m) => (
            <label key={m} className={ui.check}>
              <input className={ui.accent} type="radio" name="inputMode" checked={settings.inputMode === m}
                onChange={() => onChange({ ...settings, inputMode: m })} />
              {m === 'both' ? 'Voice + chat' : m === 'voice' ? 'Voice only' : 'Chat only'}
            </label>
          ))}
        </div>
      </div>

      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Messages</h3>
        <div className={ui.settingCol}><label className={ui.settingColLabel}>Welcome message</label>
          <textarea className={ui.cx(ui.field, 'w-full resize-y')} rows={2} value={settings.welcomeMessage}
            onChange={(e) => onChange({ ...settings, welcomeMessage: e.target.value })} /></div>
        <div className={ui.settingCol}><label className={ui.settingColLabel}>Completion message</label>
          <textarea className={ui.cx(ui.field, 'w-full resize-y')} rows={2} value={settings.completionMessage}
            onChange={(e) => onChange({ ...settings, completionMessage: e.target.value })} /></div>
      </div>

      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Persona</h3>
        <p className={ui.muted}>How the assistant carries itself (applies to LLM-backed conversations).</p>
        <div className={ui.settingRow}>
          <label className={ui.settingLabel}>Tone</label>
          {(['neutral', 'professional', 'friendly', 'playful'] as const).map((t) => (
            <label key={t} className={ui.check}>
              <input
                className={ui.accent}
                type="radio"
                name="persona-tone"
                checked={(settings.persona?.tone ?? 'neutral') === t}
                onChange={() => onChange({ ...settings, persona: { ...settings.persona, tone: t } })}
              />
              {t[0].toUpperCase() + t.slice(1)}
            </label>
          ))}
        </div>
        <div className={ui.settingRow}>
          <label className={ui.settingLabel}>Language</label>
          <input
            className={ui.field}
            placeholder="auto (e.g. en, de, fr)"
            value={settings.persona?.language ?? ''}
            onChange={(e) =>
              onChange({ ...settings, persona: { ...settings.persona, language: e.target.value || undefined } })
            }
          />
        </div>
        <div className={ui.settingCol}>
          <label className={ui.settingColLabel}>Extra instructions for the assistant</label>
          <textarea
            className={ui.cx(ui.field, 'w-full resize-y')}
            rows={2}
            placeholder="e.g. Mention that we reply within one business day."
            value={settings.persona?.instructions ?? ''}
            onChange={(e) =>
              onChange({ ...settings, persona: { ...settings.persona, instructions: e.target.value || undefined } })
            }
          />
        </div>
      </div>

      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Voice</h3>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Speaking rate ({settings.voice.rate.toFixed(1)}×)</label>
          <input className={ui.accent} type="range" min="0.5" max="1.6" step="0.1" value={settings.voice.rate}
            onChange={(e) => onChange({ ...settings, voice: { ...settings.voice, rate: Number(e.target.value) } })} /></div>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Pitch ({settings.voice.pitch.toFixed(1)})</label>
          <input className={ui.accent} type="range" min="0.5" max="1.6" step="0.1" value={settings.voice.pitch}
            onChange={(e) => onChange({ ...settings, voice: { ...settings.voice, pitch: Number(e.target.value) } })} /></div>
        <p className={ui.muted}>Uses the visitor's browser voices — free and instant. Cloud voices can be added via plugins.</p>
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
    <div className={ui.settingsGrid}>
      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Database</h3>
        <label className={ui.check}>
          <input className={ui.accent} type="checkbox" checked disabled /> Store submissions in Voiceform's database
        </label>
        <p className={ui.muted}>Always on — view them under Submissions.</p>
      </div>

      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Email notification</h3>
        <div className={ui.settingRow}><label className={ui.settingLabel}>Send to</label>
          <input className={ui.cx(ui.field, ui.grow)} type="email" placeholder="you@example.com" value={d.email ?? ''}
            onChange={(e) => set({ email: e.target.value || undefined })} /></div>
        <p className={ui.muted}>Fires the <code className={ui.codeInline}>email.send</code> hook — install a mail plugin (SMTP, Resend, SES…) to deliver.</p>
      </div>

      <div className={ui.card}>
        <h3 className={ui.cardTitle}>Webhook</h3>
        <div className={ui.settingRow}><label className={ui.settingLabel}>POST to URL</label>
          <input className={ui.cx(ui.field, ui.grow)} placeholder="https://example.com/hooks/voiceform" value={d.webhookUrl ?? ''}
            onChange={(e) => set({ webhookUrl: e.target.value || undefined })} /></div>
        <p className={ui.muted}>Every submission is POSTed as JSON — connect Zapier, n8n, Make, or your own service.</p>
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
    <div className={ui.settingsGrid}>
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
    <div className={ui.card}>
      <h3 className={ui.cardTitle}>{title}</h3>
      <p className={ui.muted}>{hint}</p>
      {multiline ? <pre className={ui.codeBlock}>{value}</pre> : <code className={ui.codeBlock}>{value}</code>}
      <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={copy}>{copied ? 'Copied ✓' : 'Copy'}</button>
    </div>
  );
}
