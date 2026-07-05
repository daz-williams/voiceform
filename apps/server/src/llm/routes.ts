import { Router, json } from 'express';
import {
  DEFAULT_SETTINGS,
  DEFAULT_THEME,
  type LlmSelection,
  type VoiceForm,
} from '@voiceform/core';
import type { Store } from '../db.js';
import { getLlmProvider, llmProviders } from './registry.js';

/**
 * Reads the active LLM selection. Installs configured before the marketplace
 * existed are migrated implicitly: a legacy Anthropic key (settings or env)
 * means "anthropic", otherwise "scripted".
 */
export function getLlmSelection(store: Store): LlmSelection {
  const rawValue = store.getSetting('llm');
  if (rawValue) {
    try {
      return JSON.parse(rawValue) as LlmSelection;
    } catch {
      /* fall through to legacy */
    }
  }
  const legacyKey = store.getSetting('ai.anthropicApiKey') || process.env.ANTHROPIC_API_KEY || '';
  const legacyProvider = store.getSetting('ai.provider') ?? 'auto';
  if (legacyProvider !== 'scripted' && legacyKey) {
    return {
      provider: 'anthropic',
      config: { apiKey: legacyKey, model: store.getSetting('ai.model') || '' },
    };
  }
  return { provider: 'scripted', config: {} };
}

export function createLlmApi(store: Store): Router {
  const router = Router();

  router.get('/llm/providers', async (_req, res) => {
    const selection = getLlmSelection(store);
    const providers = (await llmProviders()).map((p) => {
      const isActive = selection.provider === p.info.id;
      const config: Record<string, string> = {};
      for (const field of p.info.configFields) {
        config[field.key] =
          field.type === 'password' ? '' : isActive ? selection.config[field.key] ?? '' : '';
      }
      return {
        ...p.info,
        active: isActive,
        config,
        hasSecrets:
          isActive && p.info.configFields.some((f) => f.type === 'password' && selection.config[f.key]),
      };
    });
    res.json(providers);
  });

  router.put('/llm', json(), async (req, res) => {
    const provider = await getLlmProvider(req.body?.provider);
    if (!provider) return res.status(404).json({ error: 'Unknown provider' });

    const merged = mergeConfig(store, provider, req.body?.config ?? {});
    if ('error' in merged) return res.status(400).json({ error: merged.error });

    store.setSetting('llm', JSON.stringify({ provider: provider.info.id, config: merged.config }));
    res.json({ ok: true });
  });

  /**
   * Dry-run a connection without saving it: round-trip latency, the model's
   * reply to a trivial prompt, and whether reasoning/thinking output was
   * detected (so "disable thinking" can be verified per model).
   */
  router.post('/llm/test', json(), async (req, res) => {
    const provider = await getLlmProvider(req.body?.provider);
    if (!provider) return res.status(404).json({ error: 'Unknown provider' });

    const merged = mergeConfig(store, provider, req.body?.config ?? {});
    if ('error' in merged) return res.status(400).json({ error: merged.error });

    let instance;
    try {
      instance = provider.create(merged.config);
    } catch (err) {
      return res.json({ ok: false, error: String((err as Error).message ?? err) });
    }

    if (typeof (instance as any).probe === 'function') {
      return res.json(await (instance as any).probe());
    }

    // Providers without a probe (scripted, Anthropic, plugins): run one real
    // conversation turn against a minimal test form.
    const start = Date.now();
    try {
      const result = await instance.converse(TEST_FORM, [], {});
      res.json({
        ok: true,
        latencyMs: Date.now() - start,
        reply: result.reply.slice(0, 120),
        thinking: 'n/a',
      });
    } catch (err) {
      res.json({
        ok: false,
        latencyMs: Date.now() - start,
        reply: '',
        thinking: 'n/a',
        error: String((err as Error).message ?? err).slice(0, 300),
      });
    }
  });

  return router;
}

function mergeConfig(
  store: Store,
  provider: NonNullable<Awaited<ReturnType<typeof getLlmProvider>>>,
  incoming: Record<string, string>
): { config: Record<string, string> } | { error: string } {
  const previous = getLlmSelection(store);
  const config: Record<string, string> = {};
  for (const field of provider.info.configFields) {
    const value = incoming[field.key];
    if (field.type === 'password' && !value) {
      // Empty password field means "keep the saved key".
      if (previous.provider === provider.info.id && previous.config[field.key]) {
        config[field.key] = previous.config[field.key];
      }
    } else if (typeof value === 'string' && value.trim()) {
      config[field.key] = value.trim();
    }
    if (field.required && !config[field.key]) {
      return { error: `"${field.label}" is required for ${provider.info.name}` };
    }
  }
  return { config };
}

const TEST_FORM: VoiceForm = {
  id: '__connection-test',
  name: 'Connection test',
  fields: [{ id: 'name', label: 'What is your name', type: 'text', required: true }],
  theme: DEFAULT_THEME,
  settings: DEFAULT_SETTINGS,
  createdAt: '',
  updatedAt: '',
};
