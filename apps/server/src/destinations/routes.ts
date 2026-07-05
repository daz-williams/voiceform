import { Router, json } from 'express';
import { randomUUID } from 'node:crypto';
import type { DestinationSelection, Submission } from '@voiceform/core';
import type { Store } from '../db.js';
import { destinationProviders, getDestinationProvider } from './registry.js';
import { effectiveDestinations } from './engine.js';

/**
 * Destinations API. Secrets follow the marketplace convention: password
 * fields come back masked (empty + hasSecrets flag) and an empty submitted
 * password means "keep the saved one".
 */
export function createDestinationsApi(store: Store): Router {
  const router = Router();
  router.use(json({ limit: '1mb' }));

  // Marketplace cards + this form's (masked) config.
  router.get('/forms/:id/destinations', async (req, res) => {
    const form = store.getForm(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found' });
    const selections = effectiveDestinations(store, form);
    const cards = (await destinationProviders()).map((p) => {
      const sel = selections.find((s) => s.id === p.info.id);
      const config: Record<string, string> = {};
      for (const field of p.info.configFields) {
        config[field.key] = field.type === 'password' ? '' : sel?.config[field.key] ?? '';
      }
      return {
        ...p.info,
        enabled: p.info.alwaysOn || Boolean(sel?.enabled),
        config,
        hasSecrets: p.info.configFields.some((f) => f.type === 'password' && sel?.config[f.key]),
      };
    });
    res.json(cards);
  });

  router.put('/forms/:id/destinations/:provider', async (req, res) => {
    const form = store.getForm(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found' });
    const provider = await getDestinationProvider(req.params.provider);
    if (!provider) return res.status(404).json({ error: 'Unknown destination' });

    const enabled = Boolean(req.body?.enabled);
    const incoming: Record<string, string> = req.body?.config ?? {};
    const selections = effectiveDestinations(store, form);
    const previous = selections.find((s) => s.id === provider.info.id);

    const config: Record<string, string> = {};
    for (const field of provider.info.configFields) {
      const value = incoming[field.key];
      if (field.type === 'password' && !value) {
        if (previous?.config[field.key]) config[field.key] = previous.config[field.key];
      } else if (typeof value === 'string' && value.trim()) {
        config[field.key] = value.trim();
      }
      if (enabled && field.required && !config[field.key]) {
        return res.status(400).json({ error: `"${field.label}" is required for ${provider.info.name}` });
      }
    }

    const next: DestinationSelection = { id: provider.info.id, enabled, config };
    store.setFormDestinations(form.id, [
      ...selections.filter((s) => s.id !== provider.info.id),
      next,
    ]);
    res.json({ ok: true });
  });

  // Test-fire: deliver a sample submission through the drafted config, now.
  router.post('/forms/:id/destinations/:provider/test', async (req, res) => {
    const form = store.getForm(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found' });
    const provider = await getDestinationProvider(req.params.provider);
    if (!provider?.deliver) return res.status(400).json({ error: 'This destination cannot be tested' });

    // Merge drafted config over saved secrets, same rules as saving.
    const previous = effectiveDestinations(store, form).find((s) => s.id === provider.info.id);
    const incoming: Record<string, string> = req.body?.config ?? {};
    const config: Record<string, string> = {};
    for (const field of provider.info.configFields) {
      const value = incoming[field.key];
      if (field.type === 'password' && !value) {
        if (previous?.config[field.key]) config[field.key] = previous.config[field.key];
      } else if (typeof value === 'string' && value.trim()) {
        config[field.key] = value.trim();
      }
      if (field.required && !config[field.key]) {
        return res.json({ ok: false, error: `"${field.label}" is required` });
      }
    }

    const sample: Submission = {
      id: `test-${randomUUID().slice(0, 8)}`,
      formId: form.id,
      values: Object.fromEntries(
        form.fields
          .filter((f) => !['section', 'statement'].includes(f.type))
          .map((f) => [f.id, sampleValue(f.type)])
      ),
      transcript: [
        { role: 'assistant', content: 'This is a Voiceform destination test.' },
        { role: 'user', content: 'Looks good!' },
      ],
      createdAt: new Date().toISOString(),
    };

    const start = Date.now();
    try {
      await provider.deliver({ form, submission: sample, config });
      res.json({ ok: true, latencyMs: Date.now() - start });
    } catch (err) {
      res.json({ ok: false, latencyMs: Date.now() - start, error: String((err as Error).message ?? err).slice(0, 300) });
    }
  });

  router.get('/forms/:id/deliveries', (req, res) => {
    res.json(store.listDeliveries(req.params.id));
  });

  // ---- Exports ----

  router.get('/forms/:id/export.csv', (req, res) => {
    const form = store.getForm(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found' });
    const submissions = store.listSubmissions(form.id);
    const fieldIds = form.fields.filter((f) => !['section', 'statement'].includes(f.type)).map((f) => f.id);
    const extra = new Set<string>();
    for (const s of submissions) {
      for (const k of Object.keys(s.values)) if (!fieldIds.includes(k)) extra.add(k);
    }
    const columns = ['submitted_at', ...fieldIds, ...extra];
    const rows = [columns.map(csvEscape).join(',')];
    for (const s of submissions) {
      rows.push(
        columns
          .map((c) => {
            if (c === 'submitted_at') return csvEscape(s.createdAt);
            const v = s.values[c];
            return csvEscape(Array.isArray(v) ? v.join('; ') : String(v ?? ''));
          })
          .join(',')
      );
    }
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="${form.id}-submissions.csv"`);
    res.send(rows.join('\r\n'));
  });

  router.get('/forms/:id/export.json', (req, res) => {
    const form = store.getForm(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found' });
    res.setHeader('content-disposition', `attachment; filename="${form.id}-submissions.json"`);
    res.json(store.listSubmissions(form.id));
  });

  return router;
}

function csvEscape(s: string): string {
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function sampleValue(type: string): unknown {
  switch (type) {
    case 'email': return 'test@example.com';
    case 'number': return 42;
    case 'rating': return 5;
    case 'yesno': return 'Yes';
    case 'date': return new Date().toISOString().slice(0, 10);
    case 'url': return 'https://example.com';
    case 'checkbox': return ['Sample option'];
    default: return 'Sample answer';
  }
}
