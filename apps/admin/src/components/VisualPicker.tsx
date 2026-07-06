import { useEffect, useRef } from 'react';
import {
  defaultVisualSettings,
  type AiPanelSettings,
  type FormTheme,
  type VoiceVisual,
  type VVPManifest,
  type VVPTheme,
} from '@voiceform/core';
// The picker reuses the widget's real visual factories + theme resolver so the
// preview is exactly what visitors see — one source of truth, no duplication.
import { BUILTIN_VISUALS } from '../../../../packages/widget/src/visuals/registry.js';
import { toVisualTheme } from '../../../../packages/widget/src/visuals/util.js';
import * as ui from '../ui.js';

interface Props {
  panel: AiPanelSettings;
  tokens: FormTheme;
  onChange: (p: Partial<AiPanelSettings>) => void;
}

/** Which visual is selected right now (mirrors the widget's resolve logic). */
function selectedId(panel: AiPanelSettings): string {
  return panel.visualId ?? (panel.orb ? panel.orbStyle : 'minimal');
}

export function VisualPicker({ panel, tokens, onChange }: Props) {
  const current = selectedId(panel);
  const theme = toVisualTheme(tokens);
  const selected = BUILTIN_VISUALS.find((v) => v.manifest.id === current);

  function select(v: VoiceVisual) {
    if (v.manifest.id === current) return;
    const patch: Partial<AiPanelSettings> = {
      visualId: v.manifest.id,
      orb: v.manifest.id !== 'minimal',
      visualSettings: defaultVisualSettings(v.manifest),
    };
    // Keep the legacy field in sync so older widget builds still render something.
    if (v.kind === 'css') patch.orbStyle = v.manifest.id as AiPanelSettings['orbStyle'];
    onChange(patch);
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {BUILTIN_VISUALS.map((v) => {
          const active = v.manifest.id === current;
          return (
            <button
              key={v.manifest.id}
              type="button"
              onClick={() => select(v)}
              title={v.manifest.description}
              className={ui.cx(
                'group flex flex-col overflow-hidden rounded-lg border text-left transition',
                active ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-accent/60',
              )}
            >
              <div
                className="flex h-16 items-center justify-center"
                style={{ background: theme.surface }}
              >
                <VisualThumb visual={v} theme={theme} />
              </div>
              <div className="flex items-center gap-1.5 px-2 py-1.5">
                <span className="text-[12px] font-semibold">{v.manifest.name}</span>
                {active && <span className="text-accent">✓</span>}
                {v.kind === 'css' && (
                  <span className={ui.cx(ui.muted, 'ml-auto text-[10px]')}>orb</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
      {selected?.manifest.description && (
        <p className={ui.cx(ui.muted, 'mt-2 text-[12px]')}>{selected.manifest.description}</p>
      )}
      {selected && <VisualSettings manifest={selected.manifest} panel={panel} onChange={onChange} />}
    </div>
  );
}

/** A painted still of the visual (canvas), or a CSS emblem for the legacy orbs. */
function VisualThumb({ visual, theme }: { visual: VoiceVisual; theme: VVPTheme }) {
  if (visual.kind === 'canvas' && visual.create) {
    return <CanvasThumb visual={visual} theme={theme} />;
  }
  // Simple emblems for the four CSS orbs — accent-driven, no canvas needed.
  const accent = theme.accent;
  if (visual.manifest.id === 'wave') {
    return (
      <div className="flex items-end gap-[3px]" style={{ height: 26 }}>
        {[10, 20, 26, 16, 22].map((h, i) => (
          <span key={i} style={{ width: 4, height: h, borderRadius: 2, background: accent }} />
        ))}
      </div>
    );
  }
  if (visual.manifest.id === 'ring') {
    return <span style={{ width: 34, height: 34, borderRadius: '50%', border: `3px solid ${accent}` }} />;
  }
  if (visual.manifest.id === 'minimal') {
    return (
      <span
        style={{ width: 34, height: 34, borderRadius: '50%', border: `1px solid ${accent}`, opacity: 0.7 }}
      />
    );
  }
  // pulse
  return (
    <span
      style={{
        width: 36,
        height: 36,
        borderRadius: '50%',
        background: `radial-gradient(circle at 34% 30%, #fff, ${accent} 60%)`,
      }}
    />
  );
}

/** Renders one deterministic speaking frame of a canvas visual. */
function CanvasThumb({ visual, theme }: { visual: VoiceVisual; theme: VVPTheme }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !visual.create) return;
    const W = cv.clientWidth || 132;
    const H = cv.clientHeight || 64;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const plugin = visual.create();
    plugin.init(ctx, { width: W, height: H, settings: {} });
    try {
      plugin.render({
        t: 2.2,
        dt: 0,
        width: W,
        height: H,
        state: 'speaking',
        level: 0.82,
        raw: 0.82,
        reducedMotion: false,
        theme,
      });
    } catch {
      /* a bad visual shouldn't break the picker */
    }
    plugin.destroy();
  }, [visual, theme.accent, theme.text, theme.surface, theme.isDark]);
  return <canvas ref={ref} className="h-16 w-full" />;
}

/** Renders the selected visual's author-defined settings schema. */
function VisualSettings({
  manifest,
  panel,
  onChange,
}: {
  manifest: VVPManifest;
  panel: AiPanelSettings;
  onChange: (p: Partial<AiPanelSettings>) => void;
}) {
  const schema = manifest.settings ?? [];
  if (!schema.length) return null;
  const values = { ...defaultVisualSettings(manifest), ...(panel.visualSettings ?? {}) };
  const set = (key: string, value: unknown) =>
    onChange({ visualSettings: { ...values, [key]: value } });

  return (
    <div className="mt-3 flex flex-col gap-2.5 rounded-lg bg-surface-2 p-3">
      <div className={ui.cx(ui.muted, 'text-[11px] font-semibold uppercase tracking-wide')}>
        {manifest.name} options
      </div>
      {schema.map((s) => {
        if (s.type === 'range') {
          return (
            <div key={s.key}>
              <label className="mb-1 block text-[12px] font-medium">
                {s.label} — {Number(values[s.key] ?? s.default)}
              </label>
              <input
                className={ui.cx(ui.accent, 'w-full')}
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={Number(values[s.key] ?? s.default)}
                onChange={(e) => set(s.key, Number(e.target.value))}
              />
            </div>
          );
        }
        if (s.type === 'toggle') {
          return (
            <label key={s.key} className={ui.check}>
              <input
                className={ui.accent}
                type="checkbox"
                checked={Boolean(values[s.key] ?? s.default)}
                onChange={(e) => set(s.key, e.target.checked)}
              />
              {s.label}
            </label>
          );
        }
        if (s.type === 'select') {
          return (
            <div key={s.key}>
              <label className="mb-1 block text-[12px] font-medium">{s.label}</label>
              <select
                className={ui.cx(ui.field, 'w-full')}
                value={String(values[s.key] ?? s.default)}
                onChange={(e) => set(s.key, e.target.value)}
              >
                {s.options.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
          );
        }
        // color
        return (
          <div key={s.key} className="flex items-center gap-2">
            <input
              type="color"
              value={String(values[s.key] ?? s.default)}
              onChange={(e) => set(s.key, e.target.value)}
            />
            <label className="text-[12px] font-medium">{s.label}</label>
          </div>
        );
      })}
    </div>
  );
}
