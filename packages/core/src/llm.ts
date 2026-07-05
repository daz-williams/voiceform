import type { SpeechConfigField } from './speech.js';

/**
 * LLM provider descriptors — the "AI Model" marketplace, mirroring the
 * speech provider system. Plugins add vendors via the 'llm.providers' filter:
 *
 *   hooks.addFilter('llm.providers', (providers) => [...providers, mine])
 */
export interface LlmProviderInfo {
  id: string;
  name: string;
  vendor: string;
  description: string;
  badges: string[];
  configFields: SpeechConfigField[];
  docsUrl?: string;
}

export interface LlmSelection {
  provider: string;
  config: Record<string, string>;
}
