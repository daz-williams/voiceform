import { Router, json } from 'express';
import type { LlmSelection } from '@voiceform/core';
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

    const previous = getLlmSelection(store);
    const incoming: Record<string, string> = req.body?.config ?? {};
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
        return res
          .status(400)
          .json({ error: `"${field.label}" is required for ${provider.info.name}` });
      }
    }

    store.setSetting('llm', JSON.stringify({ provider: provider.info.id, config }));
    res.json({ ok: true });
  });

  return router;
}
