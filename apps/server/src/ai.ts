import {
  AnthropicProvider,
  ScriptedProvider,
  hooks,
  type AIProvider,
  type ChatMessage,
  type ConverseResult,
  type VoiceForm,
} from '@voiceform/core';
import type { Store } from './db.js';

const scripted = new ScriptedProvider();

/**
 * Picks the AI provider for a conversation turn.
 * Priority: admin settings -> ANTHROPIC_API_KEY env var -> scripted fallback.
 * The 'ai.provider' filter lets plugins substitute any other model.
 */
export async function resolveProvider(store: Store): Promise<AIProvider> {
  const configured = store.getSetting('ai.provider') ?? 'auto';
  const apiKey = store.getSetting('ai.anthropicApiKey') || process.env.ANTHROPIC_API_KEY || '';
  const model = store.getSetting('ai.model') || undefined;

  let provider: AIProvider = scripted;
  if (configured !== 'scripted' && apiKey) {
    provider = new AnthropicProvider({ apiKey, model });
  }
  return hooks.applyFilters<AIProvider>('ai.provider', provider, store);
}

export async function converse(
  store: Store,
  form: VoiceForm,
  messages: ChatMessage[],
  values: Record<string, unknown>
): Promise<ConverseResult & { provider: string }> {
  const provider = await resolveProvider(store);
  try {
    const result = await provider.converse(form, messages, values);
    const filtered = await hooks.applyFilters<ConverseResult>('converse.result', result, form);
    return { ...filtered, provider: provider.name };
  } catch (err) {
    if (provider.name === 'scripted') throw err;
    console.error(`  [ai] ${provider.name} provider failed, falling back to scripted:`, err);
    const result = await scripted.converse(form, messages, values);
    return { ...result, provider: 'scripted (fallback)' };
  }
}
