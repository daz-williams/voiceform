import {
  ScriptedProvider,
  hooks,
  type AIProvider,
  type ChatMessage,
  type ConverseResult,
  type VoiceForm,
} from '@voiceform/core';
import type { Store } from './db.js';
import { getLlmProvider } from './llm/registry.js';
import { getLlmSelection } from './llm/routes.js';

const scripted = new ScriptedProvider();

/**
 * Picks the AI provider for a conversation turn from the LLM marketplace
 * selection (Admin -> AI Model -> LLM Settings). The 'ai.provider' filter
 * lets plugins substitute anything else.
 */
export async function resolveProvider(store: Store): Promise<AIProvider> {
  const selection = getLlmSelection(store);
  const entry = await getLlmProvider(selection.provider);
  let provider: AIProvider = scripted;
  if (entry) {
    try {
      provider = entry.create(selection.config);
    } catch (err) {
      console.error(`  [ai] could not create provider "${selection.provider}":`, err);
    }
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
