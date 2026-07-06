import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_AI_PANEL,
  DEFAULT_LAYOUT,
  DEFAULT_THEME,
  type AiPanelSettings,
  type FormTheme,
  type LayoutMode,
  type Theme,
  type ThemeLayout,
} from '@voiceform/core';
import { api, type FormWithCount, type StarterTheme } from '../api.js';
import type { View } from '../App.js';
import { useModal } from '../components/Modal.js';
import * as ui from '../ui.js';

/**
 * The Customizer — Voiceform's answer to the WordPress Customizer. Controls on
 * the left, a live widget on the right rendering a real form. Every change is
 * pushed into the preview iframe via postMessage; nothing persists until
 * "Publish". The preview channel is the widget's own `voiceform:preview`
 * message, so what you see is exactly what visitors get.
 */
export function Customizer({ themeId, onNavigate }: { themeId: string; onNavigate: (v: View) => void }) {
  const { confirmModal } = useModal();
  const [saved, setSaved] = useState<Theme | null>(null);
  const [draft, setDraft] = useState<Theme | null>(null);
  const [starters, setStarters] = useState<StarterTheme[]>([]);
  const [forms, setForms] = useState<FormWithCount[]>([]);
  const [previewFormId, setPreviewFormId] = useState('');
  const [section, setSection] = useState('layout');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    Promise.all([api.getTheme(themeId), api.listForms(), api.listThemes()])
      .then(([theme, allForms, index]) => {
        setSaved(theme);
        // Resume from the saved draft when one exists; otherwise the live theme.
        setDraft(theme.draft ? { ...theme, ...theme.draft, draft: undefined } : theme);
        setStarters(index.starters);
        setForms(allForms);
        const linked = allForms.find((f) => f.themeId === theme.id);
        setPreviewFormId(linked?.id ?? allForms[0]?.id ?? '');
      })
      .catch((e) => setError((e as Error).message));
  }, [themeId]);

  // Push the draft into the preview on every change (and once on iframe load).
  function pushPreview(theme: Theme | null = draft) {
    if (!theme) return;
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: 'voiceform:preview',
        presentation: {
          tokens: theme.tokens,
          layout: theme.layout,
          aiPanel: theme.aiPanel,
          customCss: theme.customCss,
        },
      },
      window.location.origin,
    );
  }

  useEffect(() => {
    pushPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  function patch(p: Partial<Theme>) {
    setDraft((d) => (d ? { ...d, ...p } : d));
  }
  function patchTokens(p: Partial<FormTheme>) {
    setDraft((d) => (d ? { ...d, tokens: { ...d.tokens, ...p } } : d));
  }
  function patchLayout(p: Partial<ThemeLayout>) {
    setDraft((d) => (d ? { ...d, layout: { ...d.layout, ...p } } : d));
  }
  function patchPanel(p: Partial<AiPanelSettings>) {
    setDraft((d) => (d ? { ...d, aiPanel: { ...d.aiPanel, ...p } } : d));
  }

  async function publish() {
    if (!draft) return;
    setBusy(true);
    setError('');
    try {
      const updated = await api.updateTheme(draft.id, { ...draft, draft: undefined });
      setSaved(updated);
      setDraft(updated);
      setNote('Published ✓');
      setTimeout(() => setNote(''), 2000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** Persist as a draft — visitors keep seeing the published version. */
  async function saveDraft() {
    if (!draft) return;
    setBusy(true);
    setError('');
    try {
      const updated = await api.saveThemeDraft(draft.id, { ...draft, draft: undefined });
      setSaved(updated);
      setNote('Draft saved ✓');
      setTimeout(() => setNote(''), 2000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /**
   * Reset the editor to this theme's starting point: the starter it was
   * created from, or factory defaults. Only the editing state changes —
   * nothing is live (or even saved) until Save/Publish.
   */
  async function resetToDefaults() {
    if (!draft) return;
    const origin = starters.find((s) => s.id === saved?.origin);
    const ok = await confirmModal({
      title: 'Reset to defaults',
      message: origin
        ? `Reset the editor to the "${origin.name}" starter this theme was created from? Your name and description are kept. Nothing changes for visitors until you Save or Publish.`
        : 'Reset the editor to Voiceform’s factory defaults? Your name and description are kept. Nothing changes for visitors until you Save or Publish.',
      confirmLabel: 'Reset',
    });
    if (!ok) return;
    setDraft({
      ...draft,
      tokens: { ...(origin?.tokens ?? DEFAULT_THEME) },
      layout: { ...(origin?.layout ?? DEFAULT_LAYOUT) },
      aiPanel: { ...(origin?.aiPanel ?? DEFAULT_AI_PANEL) },
      customCss: origin?.customCss,
    });
  }

  /** Throw away local edits and the server draft; back to the published look. */
  async function discard() {
    if (!saved) return;
    setBusy(true);
    setError('');
    try {
      const updated = saved.draft ? await api.discardThemeDraft(saved.id) : saved;
      setSaved(updated);
      setDraft(updated);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const body = (t: Theme) =>
    JSON.stringify([t.name, t.description, t.tokens, t.layout, t.aiPanel, t.customCss]);
  const lastPersisted = saved ? (saved.draft ? { ...saved, ...saved.draft } : saved) : null;
  // Anything not yet saved as a draft?
  const saveDirty = lastPersisted && draft && body(lastPersisted as Theme) !== body(draft);
  // Anything visitors aren't seeing yet (unsaved edits or a saved draft)?
  const publishDirty = saved && draft && (Boolean(saved.draft) || body(saved) !== body(draft));

  if (error && !draft) return <div className={ui.page}><p className={ui.errorText}>{error}</p></div>;
  if (!draft) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  const SECTIONS: Array<[string, string]> = [
    ['layout', 'Layout'],
    ['colors', 'Colors'],
    ['typography', 'Typography'],
    ['shape', 'Sizes & shape'],
    ['brand', 'Logo & branding'],
    ['ai', 'AI panel'],
    ['css', 'Custom CSS'],
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ---- Top bar ---- */}
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5">
        <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => onNavigate({ name: 'themes' })}>
          ← Themes
        </button>
        <input
          className={ui.cx(ui.field, 'font-bold')}
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
        <span className="flex-1" />
        <label className={ui.cx(ui.muted, 'text-xs')}>Preview with</label>
        <select className={ui.field} value={previewFormId} onChange={(e) => setPreviewFormId(e.target.value)}>
          {forms.map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
        {note && <span className={ui.savedNote}>{note}</span>}
        {error && <span className={ui.errorText}>{error}</span>}
        {publishDirty && !note && (
          <span className={ui.cx(ui.muted, 'text-xs')}>Unpublished changes</span>
        )}
        {publishDirty && (
          <button className={ui.cx(ui.btn, ui.btnSmall)} disabled={busy} onClick={discard}>
            Discard
          </button>
        )}
        <button
          className={ui.cx(ui.btn, ui.btnSmall)}
          disabled={busy || !saveDirty}
          title="Keep your changes without making them live"
          onClick={saveDraft}
        >
          Save
        </button>
        <button
          className={ui.cx(ui.btn, ui.btnSmall, ui.btnPrimary)}
          disabled={busy || !publishDirty}
          title="Make these changes live for every form using this theme"
          onClick={publish}
        >
          {busy ? '…' : 'Publish'}
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* ---- Controls ---- */}
        <div className="flex w-[300px] shrink-0 flex-col overflow-y-auto border-r border-line">
          <div className={ui.cx(ui.tabs, 'mb-0 flex-wrap gap-0 border-b px-2')}>
            {SECTIONS.map(([id, label]) => (
              <button key={id} className={ui.tabBtn(section === id)} onClick={() => setSection(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-4 p-4">
            {section === 'layout' && <LayoutSection layout={draft.layout} onChange={patchLayout} />}
            {section === 'colors' && <ColorsSection tokens={draft.tokens} onChange={patchTokens} />}
            {section === 'typography' && <TypographySection tokens={draft.tokens} onChange={patchTokens} />}
            {section === 'shape' && <ShapeSection tokens={draft.tokens} onChange={patchTokens} />}
            {section === 'brand' && <BrandSection tokens={draft.tokens} onChange={patchTokens} />}
            {section === 'ai' && <AiSection panel={draft.aiPanel} onChange={patchPanel} />}
            {section === 'css' && (
              <div>
                <Label>Raw CSS appended to the widget (scoped to .vf- classes)</Label>
                <textarea
                  className={ui.cx(ui.field, 'h-64 w-full resize-y font-mono text-xs')}
                  placeholder={'.vf-submit { text-transform: uppercase; }'}
                  value={draft.customCss ?? ''}
                  onChange={(e) => patch({ customCss: e.target.value })}
                />
              </div>
            )}
          </div>
          <div className="mt-auto border-t border-line p-3">
            <button
              className={ui.cx(ui.btn, ui.btnSmall, 'w-full text-muted')}
              onClick={resetToDefaults}
            >
              ↺ Reset to defaults
            </button>
          </div>
        </div>

        {/* ---- Live preview ---- */}
        {/* Sticky + viewport-bounded so it stays on screen no matter how far
            the controls column grows (e.g. the Voice Visual gallery). */}
        <div className="sticky top-0 min-w-0 flex-1 self-start bg-surface-2 p-3">
          {previewFormId ? (
            <iframe
              ref={iframeRef}
              key={previewFormId}
              title="Theme preview"
              src={`/f/${encodeURIComponent(previewFormId)}`}
              className="h-[calc(100dvh-128px)] max-h-[760px] w-full rounded-lg border border-line bg-transparent"
              onLoad={() => {
                // The widget fetches its form async; nudge it a few times.
                pushPreview();
                setTimeout(() => pushPreview(), 400);
                setTimeout(() => pushPreview(), 1200);
              }}
            />
          ) : (
            <p className={ui.cx(ui.muted, 'p-6')}>Create a form first to preview this theme.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= sections ================= */

function Label({ children }: { children: React.ReactNode }) {
  return <label className="mb-1.5 block text-xs font-semibold text-muted">{children}</label>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13px] text-muted">{label}</span>
      {children}
    </div>
  );
}

const LAYOUTS: Array<{ mode: LayoutMode; label: string; hint: string }> = [
  { mode: 'split-horizontal', label: '50 / 50', hint: 'Form left, assistant right — the classic.' },
  { mode: 'split-vertical', label: 'Stacked', hint: 'Form on top, assistant below.' },
  { mode: 'form-dominant', label: '75 / 25', hint: 'Form leads, slim assistant rail.' },
  { mode: 'assistant-dominant', label: '25 / 75', hint: 'Assistant leads, compact form.' },
  { mode: 'floating-chat', label: 'Floating chat', hint: 'Full-width form; assistant in a launcher bubble.' },
  { mode: 'fullscreen-chat', label: 'Fullscreen', hint: 'Conversation-first; answers behind a toggle.' },
];

function LayoutSection({ layout, onChange }: { layout: ThemeLayout; onChange: (p: Partial<ThemeLayout>) => void }) {
  return (
    <>
      <div>
        <Label>Form ↔ assistant layout</Label>
        <div className="flex flex-col gap-1.5">
          {LAYOUTS.map((l) => (
            <button
              key={l.mode}
              className={ui.cx(
                'cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors',
                layout.mode === l.mode ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted',
              )}
              onClick={() => onChange({ mode: l.mode })}
            >
              <LayoutGlyph mode={l.mode} />
              <span className="ml-2 text-[13px] font-semibold">{l.label}</span>
              <p className="m-0 mt-0.5 text-xs text-muted">{l.hint}</p>
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>On phones</Label>
        <div className="flex gap-3">
          {(['stack', 'bubble'] as const).map((m) => (
            <label key={m} className={ui.check}>
              <input
                className={ui.accent}
                type="radio"
                checked={layout.mobile === m}
                onChange={() => onChange({ mobile: m })}
              />
              {m === 'stack' ? 'Stack panels' : 'Floating bubble'}
            </label>
          ))}
        </div>
      </div>
    </>
  );
}

/** Tiny schematic of each layout, drawn with two divs. */
function LayoutGlyph({ mode }: { mode: LayoutMode }) {
  const base = 'inline-flex h-6 w-9 gap-[2px] rounded-[3px] border border-muted p-[2px] align-middle';
  const cell = 'rounded-[1px] bg-muted/50';
  const accent = 'rounded-[1px] bg-accent/70';
  switch (mode) {
    case 'split-vertical':
      return <span className={ui.cx(base, 'flex-col')}><span className={ui.cx(cell, 'flex-1')} /><span className={ui.cx(accent, 'flex-1')} /></span>;
    case 'form-dominant':
      return <span className={base}><span className={ui.cx(cell, 'flex-[3]')} /><span className={ui.cx(accent, 'flex-1')} /></span>;
    case 'assistant-dominant':
      return <span className={base}><span className={ui.cx(cell, 'flex-1')} /><span className={ui.cx(accent, 'flex-[3]')} /></span>;
    case 'floating-chat':
      return <span className={ui.cx(base, 'relative')}><span className={ui.cx(cell, 'flex-1')} /><span className="absolute bottom-[3px] right-[3px] h-2 w-2 rounded-full bg-accent" /></span>;
    case 'fullscreen-chat':
      return <span className={base}><span className={ui.cx(accent, 'flex-1')} /></span>;
    default:
      return <span className={base}><span className={ui.cx(cell, 'flex-1')} /><span className={ui.cx(accent, 'flex-1')} /></span>;
  }
}

function ColorsSection({ tokens, onChange }: { tokens: FormTheme; onChange: (p: Partial<FormTheme>) => void }) {
  const entries: Array<[keyof FormTheme, string]> = [
    ['primaryColor', 'Primary / accent'],
    ['backgroundColor', 'Background'],
    ['surfaceColor', 'Surface (panels, inputs)'],
    ['textColor', 'Text'],
    ['mutedColor', 'Muted text'],
    ['errorColor', 'Error'],
    ['successColor', 'Success'],
  ];
  return (
    <>
      {entries.map(([key, label]) => (
        <Row key={key} label={label}>
          <input
            className={ui.fieldColor}
            type="color"
            value={(tokens[key] as string) || defaultFor(key)}
            onChange={(e) => onChange({ [key]: e.target.value })}
          />
        </Row>
      ))}
      <ContrastWarning tokens={tokens} />
    </>
  );
}

function defaultFor(key: keyof FormTheme): string {
  return ({ mutedColor: '#9aa0b4', errorColor: '#ff7675', successColor: '#55efc4' } as Record<string, string>)[key as string] ?? '#000000';
}

/** WCAG-ish luminance check between text and background. */
function ContrastWarning({ tokens }: { tokens: FormTheme }) {
  const ratio = contrast(tokens.textColor, tokens.backgroundColor);
  if (ratio >= 4.5) return null;
  return (
    <p className="m-0 rounded-lg bg-[#d4a02024] px-3 py-2 text-xs text-[#c98a12] dark:bg-[#ffd76e1a] dark:text-[#ffd76e]">
      ⚠ Text/background contrast is {ratio.toFixed(1)}:1 — below the 4.5:1 accessibility guideline.
    </p>
  );
}

function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const m = hex.replace('#', '');
    if (m.length < 6) return 0;
    const [r, g, b2] = [0, 2, 4].map((i) => {
      const c = parseInt(m.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const FONT_STACKS: Array<[string, string]> = [
  ["'Inter', system-ui, sans-serif", 'Inter'],
  ['system-ui, -apple-system, sans-serif', 'System'],
  ["'Georgia', 'Times New Roman', serif", 'Serif'],
  ["'IBM Plex Mono', ui-monospace, monospace", 'Mono'],
  ["'Trebuchet MS', Verdana, sans-serif", 'Rounded'],
];

function TypographySection({ tokens, onChange }: { tokens: FormTheme; onChange: (p: Partial<FormTheme>) => void }) {
  return (
    <>
      <div>
        <Label>Font</Label>
        <div className="flex flex-col gap-1.5">
          {FONT_STACKS.map(([stack, label]) => (
            <button
              key={label}
              className={ui.cx(
                'cursor-pointer rounded-lg border px-3 py-2 text-left text-[15px]',
                tokens.fontFamily === stack ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted',
              )}
              style={{ fontFamily: stack }}
              onClick={() => onChange({ fontFamily: stack })}
            >
              {label} — Aa Bb Cc
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>Custom font stack</Label>
        <input className={ui.cx(ui.field, 'w-full')} value={tokens.fontFamily} onChange={(e) => onChange({ fontFamily: e.target.value })} />
      </div>
      <div>
        <Label>Base size — {tokens.fontSize ?? '16px'}</Label>
        <input
          className={ui.cx(ui.accent, 'w-full')}
          type="range"
          min="13"
          max="20"
          value={parseInt(tokens.fontSize ?? '16', 10)}
          onChange={(e) => onChange({ fontSize: `${e.target.value}px` })}
        />
      </div>
    </>
  );
}

function ShapeSection({ tokens, onChange }: { tokens: FormTheme; onChange: (p: Partial<FormTheme>) => void }) {
  return (
    <>
      <div>
        <Label>Corner radius — {tokens.borderRadius}</Label>
        <input
          className={ui.cx(ui.accent, 'w-full')}
          type="range"
          min="0"
          max="28"
          value={parseInt(tokens.borderRadius, 10) || 0}
          onChange={(e) => onChange({ borderRadius: `${e.target.value}px` })}
        />
      </div>
      <div>
        <Label>Spacing density</Label>
        <div className="flex flex-col gap-1.5">
          {(['compact', 'cozy', 'spacious'] as const).map((s) => (
            <label key={s} className={ui.check}>
              <input className={ui.accent} type="radio" checked={(tokens.spacing ?? 'cozy') === s} onChange={() => onChange({ spacing: s })} />
              {s[0].toUpperCase() + s.slice(1)}
            </label>
          ))}
        </div>
      </div>
      <div>
        <Label>Shadow depth</Label>
        <div className="flex flex-col gap-1.5">
          {(['none', 'soft', 'strong'] as const).map((s) => (
            <label key={s} className={ui.check}>
              <input className={ui.accent} type="radio" checked={(tokens.shadow ?? 'none') === s} onChange={() => onChange({ shadow: s })} />
              {s[0].toUpperCase() + s.slice(1)}
            </label>
          ))}
        </div>
      </div>
    </>
  );
}

function BrandSection({ tokens, onChange }: { tokens: FormTheme; onChange: (p: Partial<FormTheme>) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  function upload(file: File) {
    setUploading(true);
    setUploadError('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const { url } = await api.uploadImage(file.name, String(reader.result));
        onChange({ logoUrl: url });
      } catch (e) {
        setUploadError((e as Error).message);
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      setUploadError('Could not read that file.');
      setUploading(false);
    };
    reader.readAsDataURL(file);
  }

  return (
    <>
      <div>
        <Label>Logo</Label>
        {tokens.logoUrl && (
          <img src={tokens.logoUrl} alt="Logo preview" className="mb-2 max-h-12 rounded bg-surface-2 p-1" />
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = '';
          }}
        />
        <div className="flex gap-2">
          <button className={ui.cx(ui.btn, ui.btnSmall)} disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? 'Uploading…' : tokens.logoUrl ? 'Replace image' : 'Upload image'}
          </button>
          {tokens.logoUrl && (
            <button className={ui.cx(ui.btn, ui.btnSmall, ui.btnDanger)} onClick={() => onChange({ logoUrl: '' })}>
              Remove
            </button>
          )}
        </div>
        {uploadError && <p className={ui.errorText}>{uploadError}</p>}
      </div>
      <div>
        <Label>…or logo URL</Label>
        <input className={ui.cx(ui.field, 'w-full')} placeholder="https://…/logo.svg" value={tokens.logoUrl ?? ''} onChange={(e) => onChange({ logoUrl: e.target.value })} />
      </div>
      <div>
        <Label>Brand name (shown beside the logo)</Label>
        <input
          className={ui.cx(ui.field, 'w-full')}
          placeholder="e.g. Acme Inc."
          value={tokens.brandName ?? ''}
          onChange={(e) => onChange({ brandName: e.target.value })}
        />
      </div>
      <div>
        <Label>Logo height — {tokens.logoSize ?? '36px'}</Label>
        <input className={ui.cx(ui.accent, 'w-full')} type="range" min="20" max="80" value={parseInt(tokens.logoSize ?? '36', 10)} onChange={(e) => onChange({ logoSize: `${e.target.value}px` })} />
      </div>
      <div>
        <Label>Header alignment</Label>
        <div className="flex gap-3">
          {(['left', 'center'] as const).map((p) => (
            <label key={p} className={ui.check}>
              <input className={ui.accent} type="radio" checked={(tokens.logoPosition ?? 'left') === p} onChange={() => onChange({ logoPosition: p })} />
              {p[0].toUpperCase() + p.slice(1)}
            </label>
          ))}
        </div>
      </div>
      <label className={ui.check}>
        <input className={ui.accent} type="checkbox" checked={tokens.poweredBy !== false} onChange={(e) => onChange({ poweredBy: e.target.checked })} />
        Show “Powered by Voiceform”
      </label>
    </>
  );
}

function AiSection({ panel, onChange }: { panel: AiPanelSettings; onChange: (p: Partial<AiPanelSettings>) => void }) {
  return (
    <>
      <label className={ui.check}>
        <input className={ui.accent} type="checkbox" checked={panel.orb} onChange={(e) => onChange({ orb: e.target.checked })} />
        Show the voice orb
      </label>
      {panel.orb && (
        <>
          <div>
            <Label>Orb style</Label>
            <div className="flex flex-col gap-1.5">
              {(
                [
                  ['pulse', 'Pulse — glowing gradient sphere'],
                  ['ring', 'Ring — hollow halo'],
                  ['wave', 'Wave — bars on a quiet disc'],
                  ['minimal', 'Minimal — flat mic button'],
                ] as const
              ).map(([style, label]) => (
                <label key={style} className={ui.check}>
                  <input className={ui.accent} type="radio" checked={panel.orbStyle === style} onChange={() => onChange({ orbStyle: style })} />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div>
            <Label>Orb size — {panel.orbSize}px</Label>
            <input className={ui.cx(ui.accent, 'w-full')} type="range" min="90" max="260" step="10" value={panel.orbSize} onChange={(e) => onChange({ orbSize: Number(e.target.value) })} />
          </div>
        </>
      )}
      <label className={ui.check}>
        <input className={ui.accent} type="checkbox" checked={panel.showTranscript} onChange={(e) => onChange({ showTranscript: e.target.checked })} />
        Show session chat history in voice mode
      </label>
      <label className={ui.check}>
        <input className={ui.accent} type="checkbox" checked={panel.captions} onChange={(e) => onChange({ captions: e.target.checked })} />
        Caption spoken replies (accessibility)
      </label>
      <div>
        <Label>Assistant name (optional)</Label>
        <input className={ui.cx(ui.field, 'w-full')} placeholder="e.g. Sunny" value={panel.assistantName ?? ''} onChange={(e) => onChange({ assistantName: e.target.value || undefined })} />
      </div>
    </>
  );
}
