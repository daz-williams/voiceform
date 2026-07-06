import { Router, json } from 'express';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SETTINGS,
  DEFAULT_THEME,
  hooks,
  resolvePresentation,
  type ChatMessage,
  type VoiceForm,
} from '@voiceform/core';
import type { Store } from './db.js';
import { converse } from './ai.js';
import { createSpeechApi } from './speech/routes.js';
import { createLlmApi } from './llm/routes.js';
import { createThemesApi } from './themes/routes.js';
import { createDestinationsApi } from './destinations/routes.js';
import { deliverSubmission } from './destinations/engine.js';
import { fieldTypes, formTemplates } from './forms/templates.js';

export function createApi(store: Store): Router {
  const api = Router();
  api.use(createSpeechApi(store));
  api.use(createLlmApi(store));
  api.use(createThemesApi(store));
  api.use(createDestinationsApi(store));

  // ---- Uploads (admin-only via auth middleware) ----
  // Base64 JSON keeps us dependency-free; 4 MB body ≈ 3 MB image, plenty
  // for a logo. Files land in <data>/uploads and are served at /uploads.
  const IMAGE_TYPES: Record<string, string> = {
    png: 'png', jpg: 'jpg', jpeg: 'jpg', gif: 'gif', webp: 'webp', svg: 'svg',
  };
  api.post('/uploads', json({ limit: '4mb' }), (req, res) => {
    const name = String(req.body?.filename ?? '');
    const ext = IMAGE_TYPES[name.split('.').pop()?.toLowerCase() ?? ''];
    if (!ext) return res.status(400).json({ error: 'Only png, jpg, gif, webp, or svg images' });
    const b64 = String(req.body?.data ?? '').replace(/^data:[^;]+;base64,/, '');
    let buffer: Buffer;
    try {
      buffer = Buffer.from(b64, 'base64');
    } catch {
      return res.status(400).json({ error: 'Invalid file data' });
    }
    if (!buffer.length || buffer.length > 3 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image must be between 1 byte and 3 MB' });
    }
    const uploadsDir = path.join(store.dataDir, 'uploads');
    mkdirSync(uploadsDir, { recursive: true });
    const file = `${randomUUID().slice(0, 8)}-${name.replace(/[^a-z0-9._-]/gi, '_').slice(0, 40)}`;
    writeFileSync(path.join(uploadsDir, file), buffer);
    res.status(201).json({ url: `/uploads/${file}` });
  });

  api.use(json({ limit: '1mb' }));

  /**
   * Attach the resolved presentation the widget renders from, and strip
   * destination settings — form JSON is public, destination configs are not.
   */
  function withPresentation(form: VoiceForm): VoiceForm {
    const theme = form.themeId ? store.getTheme(form.themeId) : undefined;
    return {
      ...form,
      settings: { ...form.settings, destinations: { database: true } },
      presentation: resolvePresentation(form, theme),
    };
  }

  api.get('/health', (_req, res) => res.json({ ok: true, name: 'voiceform', version: '0.1.0' }));

  // ---- Builder metadata ----

  api.get('/templates', async (_req, res) => res.json(await formTemplates()));
  api.get('/fields/types', async (_req, res) => res.json(await fieldTypes()));

  // ---- Forms ----

  api.get('/forms', (_req, res) => {
    const forms = store.listForms().map((f) => ({
      ...f,
      submissionCount: store.countSubmissions(f.id),
    }));
    res.json(forms);
  });

  api.post('/forms', async (req, res) => {
    const body = req.body ?? {};
    const now = new Date().toISOString();

    // Duplicate an existing form (`from`) or start from a template.
    if (typeof body.from === 'string' && body.from) {
      const source = store.getForm(body.from);
      if (!source) return res.status(404).json({ error: 'Source form not found' });
      // "X copy", "X copy 2", … — never "X copy copy".
      const desired =
        body.name || `${source.name.replace(/\s+copy(\s+\d+)?$/i, '')} copy`;
      const taken = new Set(store.listForms().map((f) => f.name.toLowerCase()));
      let name = desired;
      for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${desired} ${n}`;
      const copy: VoiceForm = {
        ...source,
        id: `${source.id}-copy-${randomUUID().slice(0, 6)}`,
        name,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      delete (copy as any).presentation;
      return res.status(201).json(store.saveForm(copy));
    }
    if (typeof body.template === 'string' && body.template && body.template !== 'blank') {
      const tpl = (await formTemplates()).find((t) => t.id === body.template);
      if (!tpl) return res.status(404).json({ error: 'Template not found' });
      body.fields = tpl.fields;
      body.name = body.name || tpl.name;
      if (tpl.welcomeMessage) {
        body.settings = { ...(body.settings ?? {}), welcomeMessage: tpl.welcomeMessage };
      }
    }

    const form: VoiceForm = {
      id: body.id || slugify(body.name) || randomUUID(),
      name: body.name || 'Untitled form',
      description: body.description || '',
      fields: Array.isArray(body.fields) ? body.fields : [],
      theme: { ...DEFAULT_THEME, ...(body.theme ?? {}) },
      themeId: body.themeId || store.getSetting('themes.default') || undefined,
      themeOverrides: body.themeOverrides || undefined,
      settings: mergeSettings(body.settings),
      createdAt: now,
      updatedAt: now,
    };
    if (form.themeId && !store.getTheme(form.themeId)) form.themeId = undefined;
    if (store.getForm(form.id)) {
      form.id = `${form.id}-${randomUUID().slice(0, 6)}`;
    }
    res.status(201).json(store.saveForm(form));
  });

  api.get('/forms/:id', (req, res) => {
    const form = store.getForm(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found' });
    res.json(withPresentation(form));
  });

  api.put('/forms/:id', (req, res) => {
    const existing = store.getForm(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Form not found' });
    const body = req.body ?? {};
    const updated: VoiceForm = {
      ...existing,
      name: body.name ?? existing.name,
      description: body.description ?? existing.description,
      fields: Array.isArray(body.fields) ? body.fields : existing.fields,
      theme: { ...existing.theme, ...(body.theme ?? {}) },
      archived: 'archived' in body ? Boolean(body.archived) : existing.archived,
      // themeId: explicit null/'' unlinks; undefined leaves it alone.
      themeId:
        'themeId' in body ? (body.themeId || undefined) : existing.themeId,
      themeOverrides:
        'themeOverrides' in body ? (body.themeOverrides || undefined) : existing.themeOverrides,
      // Destination settings moved to the settings store (see destinations/);
      // the embedded copy is legacy data — keep it as-is, never let a client
      // PUT (which only ever sees a stripped version) overwrite it.
      settings: body.settings
        ? { ...mergeSettings(body.settings), destinations: existing.settings.destinations }
        : existing.settings,
    };
    if (updated.themeId && !store.getTheme(updated.themeId)) updated.themeId = undefined;
    delete (updated as any).presentation; // never persist a resolved snapshot
    res.json(store.saveForm(updated));
  });

  api.delete('/forms/:id', (req, res) => {
    store.deleteForm(req.params.id);
    res.status(204).end();
  });

  // ---- Conversation ----

  api.post('/forms/:id/converse', async (req, res) => {
    const form = store.getForm(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found' });
    if (form.archived) return res.status(410).json({ error: 'This form is no longer accepting responses.' });
    const messages: ChatMessage[] = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const values: Record<string, unknown> = req.body?.values ?? {};
    if (messages.length === 0) store.recordEvent(form.id, 'start'); // conversation began
    try {
      res.json(await converse(store, form, messages, values));
    } catch (err) {
      console.error('  [ai] conversation failed:', err);
      res.status(502).json({ error: 'The assistant is unavailable right now.' });
    }
  });

  // ---- Submissions ----

  api.post('/forms/:id/submissions', async (req, res) => {
    const form = store.getForm(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found' });
    if (form.archived) return res.status(410).json({ error: 'This form is no longer accepting responses.' });

    // Honeypot: the widget sends _hp from an invisible input humans never see.
    if (typeof req.body?._hp === 'string' && req.body._hp.trim() !== '') {
      return res.status(201).json({ id: 'ok', formId: form.id, values: {}, transcript: [], createdAt: new Date().toISOString() });
    }

    let values: Record<string, unknown> = req.body?.values ?? {};
    const transcript: ChatMessage[] = Array.isArray(req.body?.transcript)
      ? req.body.transcript
      : [];

    values = await hooks.applyFilters('submission.beforeSave', values, form);
    const submission = store.createSubmission(form.id, values, transcript);
    store.recordEvent(form.id, 'submit');
    await hooks.doAction('submission.created', submission, form);
    // Fan out to destinations in the background — retries mustn't block the visitor.
    void deliverSubmission(store, form, submission).catch((err) =>
      console.error('  [destinations] delivery engine failed:', err)
    );
    res.status(201).json(submission);
  });

  api.get('/forms/:id/submissions', (req, res) => {
    res.json(store.listSubmissions(req.params.id));
  });

  // ---- Analytics ----

  api.get('/analytics', (_req, res) => {
    const { totals, daily } = store.eventStats(14);
    const forms = store.listForms().map((f) => {
      const starts = totals.find((t) => t.formId === f.id && t.kind === 'start')?.n ?? 0;
      const submits = totals.find((t) => t.formId === f.id && t.kind === 'submit')?.n ?? 0;
      return {
        id: f.id,
        name: f.name,
        archived: Boolean(f.archived),
        starts,
        submissions: submits,
        allTimeSubmissions: store.countSubmissions(f.id),
        completionRate: starts > 0 ? Math.min(1, submits / starts) : null,
      };
    });
    res.json({ forms, daily });
  });

  // ---- Settings ----

  api.get('/settings', (_req, res) => {
    const settings = store.allSettings();
    // Never expose the stored API key; report only whether one exists.
    const hasKey = Boolean(settings['ai.anthropicApiKey'] || process.env.ANTHROPIC_API_KEY);
    delete settings['ai.anthropicApiKey'];
    res.json({ ...settings, 'ai.hasApiKey': hasKey });
  });

  api.put('/settings', (req, res) => {
    const body = req.body ?? {};
    for (const [key, value] of Object.entries(body)) {
      if (typeof value === 'string') store.setSetting(key, value);
    }
    res.json({ ok: true });
  });

  return api;
}

function mergeSettings(input: any) {
  return {
    ...DEFAULT_SETTINGS,
    ...(input ?? {}),
    voice: { ...DEFAULT_SETTINGS.voice, ...(input?.voice ?? {}) },
    destinations: { ...DEFAULT_SETTINGS.destinations, ...(input?.destinations ?? {}) },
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
