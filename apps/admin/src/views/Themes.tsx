import { useEffect, useRef, useState } from 'react';
import type { Theme } from '@voiceform/core';
import { api, type StarterTheme, type ThemesIndex } from '../api.js';
import type { View } from '../App.js';
import { useModal } from '../components/Modal.js';
import * as ui from '../ui.js';

/**
 * Design -> Themes: first-class, reusable themes — one theme, many forms.
 * Your themes live in the database and open in the Customizer; starters are
 * read-only templates you copy from (like WordPress's bundled themes).
 */
export function Themes({ onNavigate }: { onNavigate: (v: View) => void }) {
  const { confirmModal } = useModal();
  const [index, setIndex] = useState<ThemesIndex | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    setIndex(await api.listThemes());
  }

  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, []);

  async function act(fn: () => Promise<unknown>) {
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function useStarter(s: StarterTheme) {
    setError('');
    try {
      const theme = await api.createTheme({ from: s.id, name: s.name });
      onNavigate({ name: 'customizer', themeId: theme.id });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function importFile(file: File) {
    void file.text().then((text) => {
      try {
        return act(() => api.importTheme(JSON.parse(text)));
      } catch {
        setError('That file is not valid JSON.');
      }
    });
  }

  if (!index) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <h1 className={ui.pageTitle}>Themes</h1>
        <div className={ui.headerActions}>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFile(f);
              e.target.value = '';
            }}
          />
          <button className={ui.btn} onClick={() => fileRef.current?.click()}>Import theme</button>
          <button
            className={ui.cx(ui.btn, ui.btnPrimary)}
            onClick={() =>
              act(async () => {
                const t = await api.createTheme({ name: 'New theme' });
                onNavigate({ name: 'customizer', themeId: t.id });
              })
            }
          >
            + New theme
          </button>
        </div>
      </header>
      <p className={ui.cx(ui.muted, ui.marketplaceBlurb)}>
        Build your brand's look once, then use it across every form. Forms pick a theme in
        their Appearance tab; the default theme is applied to new forms automatically.
      </p>
      {error && <p className={ui.errorText}>{error}</p>}

      <div className={ui.marketplace}>
        {index.themes.map((t) => (
          <ThemeCard
            key={t.id}
            theme={t}
            isDefault={index.defaultThemeId === t.id}
            onCustomize={() => onNavigate({ name: 'customizer', themeId: t.id })}
            onDuplicate={() => act(() => api.createTheme({ from: t.id }))}
            onDelete={() => {
              void confirmModal({
                title: 'Delete theme',
                message: `Delete "${t.name}"? Forms using it would keep working, but the deletion is blocked while any form is linked to it.`,
                confirmLabel: 'Delete',
                danger: true,
              }).then((ok) => ok && act(() => api.deleteTheme(t.id)));
            }}
            onMakeDefault={() => act(() => api.setDefaultTheme(t.id))}
          />
        ))}
      </div>

      <h2 className="mb-3 mt-9 text-[16px] font-bold">Starter themes</h2>
      <p className={ui.cx(ui.muted, 'mb-4 text-[13px]')}>
        Ready-made looks to build on — using one creates your own editable copy. Plugins can
        add starters via the <code className={ui.codeInline}>themes.registry</code> filter.
      </p>
      <div className={ui.marketplace}>
        {index.starters.map((s) => (
          <div key={s.id} className={ui.providerCard}>
            <Swatch tokens={s.tokens} name={s.name} />
            <div>
              <h3 className={ui.cardTitle}>{s.name}</h3>
              <p className={ui.cx(ui.providerDesc, 'mt-1')}>{s.description}</p>
            </div>
            <div className={ui.providerFoot}>
              <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => useStarter(s)}>
                Use this starter
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ThemeCard({
  theme,
  isDefault,
  onCustomize,
  onDuplicate,
  onDelete,
  onMakeDefault,
}: {
  theme: Theme;
  isDefault: boolean;
  onCustomize: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMakeDefault: () => void;
}) {
  // Preview the unpublished draft when one exists, so a "Save" in the
  // Customizer is reflected here — otherwise the swatch would keep painting
  // the old published palette while the "unpublished draft" badge shows.
  const shown = theme.draft ? { ...theme, ...theme.draft } : theme;
  return (
    <div className={ui.cx(ui.providerCard, isDefault && ui.providerActive)}>
      <Swatch tokens={shown.tokens} name={theme.name} />
      <div className={ui.providerHead}>
        <div>
          <h3 className={ui.cardTitle}>{theme.name}</h3>
          <span className={ui.vendor}>
            {shown.layout.mode.replace(/-/g, ' ')} · updated {theme.updatedAt.slice(0, 10)}
            {theme.draft && <span className="ml-1.5 font-semibold text-accent">· unpublished draft</span>}
          </span>
        </div>
        {isDefault && <span className={ui.activePill}>✓ Default</span>}
      </div>
      {theme.description && <p className={ui.providerDesc}>{theme.description}</p>}
      <div className={ui.providerFoot}>
        <button className={ui.cx(ui.btn, ui.btnSmall, ui.btnPrimary)} onClick={onCustomize}>Customize</button>
        <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={onDuplicate}>Duplicate</button>
        <a className={ui.cx(ui.btn, ui.btnSmall)} href={`/api/themes/${encodeURIComponent(theme.id)}/export`}>Export</a>
        {!isDefault && (
          <>
            <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={onMakeDefault}>Set default</button>
            <button className={ui.cx(ui.btn, ui.btnSmall, ui.btnDanger)} onClick={onDelete}>Delete</button>
          </>
        )}
      </div>
    </div>
  );
}

/** A little painted preview of the theme's palette. */
function Swatch({ tokens, name }: { tokens: Theme['tokens']; name: string }) {
  return (
    <div
      aria-label={`${name} colors`}
      className="flex h-16 items-center justify-center gap-2 rounded-lg border border-line"
      style={{ background: tokens.backgroundColor, fontFamily: tokens.fontFamily }}
    >
      <span className="h-6 w-6 rounded-full" style={{ background: tokens.primaryColor }} />
      <span
        className="rounded px-3 py-1 text-xs font-semibold"
        style={{
          background: tokens.surfaceColor,
          color: tokens.textColor,
          borderRadius: tokens.borderRadius,
        }}
      >
        Aa
      </span>
    </div>
  );
}
