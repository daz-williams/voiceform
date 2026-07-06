import { Router, json } from 'express';
import { randomUUID } from 'node:crypto';
import {
  DEFAULT_AI_PANEL,
  DEFAULT_LAYOUT,
  DEFAULT_THEME,
  type Theme,
} from '@voiceform/core';
import type { Store } from '../db.js';
import { starterThemes } from './starters.js';

/**
 * First-class themes: WordPress-style "one theme, many forms". CRUD, starter
 * gallery, JSON export/import, and an instance-wide default.
 */
export function createThemesApi(store: Store): Router {
  const router = Router();
  router.use(json({ limit: '1mb' }));

  router.get('/themes', async (_req, res) => {
    res.json({
      themes: store.listThemes(),
      starters: await starterThemes(),
      defaultThemeId: store.getSetting('themes.default') ?? null,
    });
  });

  router.get('/themes/:id', (req, res) => {
    const theme = store.getTheme(req.params.id);
    if (!theme) return res.status(404).json({ error: 'Theme not found' });
    res.json(theme);
  });

  // Create — from scratch, from a starter (`from: "starter-…"`), or duplicate
  // an existing theme (`from: <theme id>`).
  router.post('/themes', async (req, res) => {
    const body = req.body ?? {};
    let base: Partial<Theme> = {};
    if (typeof body.from === 'string' && body.from) {
      const source =
        store.getTheme(body.from) ??
        (await starterThemes()).find((s) => s.id === body.from);
      if (!source) return res.status(404).json({ error: `Source theme "${body.from}" not found` });
      base = { ...source };
      delete (base as Partial<Theme>).draft; // copies start clean
      // Remember the starter lineage so "Reset to defaults" knows what to restore.
      base.origin = body.from.startsWith('starter-') ? body.from : (source as Theme).origin;
    }
    const name = uniqueThemeName(
      store,
      body.name || (base.name ? `${stripCopySuffix(base.name)} copy` : 'Untitled theme')
    );
    const theme = normalizeTheme({
      ...base,
      ...body,
      id: slugify(name) || randomUUID(),
      name,
    });
    if (store.getTheme(theme.id)) theme.id = `${theme.id}-${randomUUID().slice(0, 6)}`;
    res.status(201).json(store.saveTheme(theme));
  });

  // Publish: apply the body to the live theme and clear any saved draft.
  router.put('/themes/:id', (req, res) => {
    const existing = store.getTheme(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Theme not found' });
    const body = req.body ?? {};
    const updated = normalizeTheme({
      ...existing,
      ...body,
      id: existing.id,
      tokens: { ...existing.tokens, ...(body.tokens ?? {}) },
      layout: { ...existing.layout, ...(body.layout ?? {}) },
      aiPanel: { ...existing.aiPanel, ...(body.aiPanel ?? {}) },
    });
    updated.draft = undefined;
    res.json(store.saveTheme(updated));
  });

  // Save without publishing: snapshot the Customizer state as a draft.
  // Visitors keep seeing the live fields until publish.
  router.put('/themes/:id/draft', (req, res) => {
    const existing = store.getTheme(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Theme not found' });
    const body = req.body ?? {};
    const draftSource = normalizeTheme({
      ...existing,
      ...body,
      id: existing.id,
      tokens: { ...existing.tokens, ...(body.tokens ?? {}) },
      layout: { ...existing.layout, ...(body.layout ?? {}) },
      aiPanel: { ...existing.aiPanel, ...(body.aiPanel ?? {}) },
    });
    const updated: Theme = {
      ...existing,
      draft: {
        name: draftSource.name,
        description: draftSource.description,
        tokens: draftSource.tokens,
        layout: draftSource.layout,
        aiPanel: draftSource.aiPanel,
        customCss: draftSource.customCss,
      },
    };
    res.json(store.saveTheme(updated));
  });

  router.delete('/themes/:id/draft', (req, res) => {
    const existing = store.getTheme(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Theme not found' });
    res.json(store.saveTheme({ ...existing, draft: undefined }));
  });

  router.delete('/themes/:id', (req, res) => {
    const used = store.formsUsingTheme(req.params.id);
    if (used.length) {
      return res.status(409).json({
        error: `Theme is used by ${used.length} form(s): ${used.map((f) => f.name).join(', ')}. Point them at another theme first.`,
      });
    }
    store.deleteTheme(req.params.id);
    if (store.getSetting('themes.default') === req.params.id) {
      store.setSetting('themes.default', '');
    }
    res.status(204).end();
  });

  router.put('/themes/:id/default', (req, res) => {
    if (!store.getTheme(req.params.id)) return res.status(404).json({ error: 'Theme not found' });
    store.setSetting('themes.default', req.params.id);
    res.json({ ok: true });
  });

  // The "theme zip" of Voiceform — one portable JSON file.
  router.get('/themes/:id/export', (req, res) => {
    const theme = store.getTheme(req.params.id);
    if (!theme) return res.status(404).json({ error: 'Theme not found' });
    res.setHeader('content-disposition', `attachment; filename="${theme.id}.voiceform-theme.json"`);
    const { draft, ...published } = theme; // exports carry only the live look
    res.json({ $schema: 'https://voiceform.dev/schemas/theme/v1', ...published });
  });

  router.post('/themes/import', (req, res) => {
    const body = req.body ?? {};
    if (!body.tokens || typeof body.name !== 'string') {
      return res.status(400).json({ error: 'Not a Voiceform theme file (missing name/tokens)' });
    }
    const name = uniqueThemeName(store, body.name);
    const theme = normalizeTheme({ ...body, name, id: slugify(name) || randomUUID() });
    if (store.getTheme(theme.id)) theme.id = `${theme.id}-${randomUUID().slice(0, 6)}`;
    res.status(201).json(store.saveTheme(theme));
  });

  return router;
}

/** "Midnight copy 2" → "Midnight", so re-copies don't stack "copy copy". */
function stripCopySuffix(name: string): string {
  return name.replace(/\s+copy(\s+\d+)?$/i, '');
}

/** Sequence colliding names: "Midnight copy", "Midnight copy 2", "… 3". */
function uniqueThemeName(store: Store, desired: string): string {
  const taken = new Set(store.listThemes().map((t) => t.name.toLowerCase()));
  if (!taken.has(desired.toLowerCase())) return desired;
  let n = 2;
  while (taken.has(`${desired} ${n}`.toLowerCase())) n++;
  return `${desired} ${n}`;
}

/** Fill in defaults so stored themes are always complete documents. */
export function normalizeTheme(input: Partial<Theme> & { id: string; name: string }): Theme {
  const now = new Date().toISOString();
  return {
    id: input.id,
    name: input.name,
    description: input.description || undefined,
    tokens: { ...DEFAULT_THEME, ...(input.tokens ?? {}) },
    layout: { ...DEFAULT_LAYOUT, ...(input.layout ?? {}) },
    aiPanel: { ...DEFAULT_AI_PANEL, ...(input.aiPanel ?? {}) },
    customCss: typeof input.customCss === 'string' && input.customCss.trim() ? input.customCss : undefined,
    origin: input.origin || undefined,
    createdAt: input.createdAt ?? now,
    updatedAt: now,
  };
}

function slugify(name?: string): string {
  return (name ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}
