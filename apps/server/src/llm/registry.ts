import {
  AnthropicProvider,
  OpenAICompatProvider,
  ScriptedProvider,
  hooks,
  type AIProvider,
  type LlmProviderInfo,
} from '@voiceform/core';

export interface LlmProviderEntry {
  info: LlmProviderInfo;
  create: (config: Record<string, string>) => AIProvider;
}

/**
 * Built-in LLM connections. The "openai-compatible" entry is the
 * bring-your-own-model door: any endpoint speaking the OpenAI protocol
 * (llama.cpp, Ollama, vLLM, LM Studio, a cloud proxy...) plugs in with a URL.
 */
const BUILTINS: LlmProviderEntry[] = [
  {
    info: {
      id: 'scripted',
      name: 'Scripted (no AI)',
      vendor: 'Built-in',
      description:
        'The keyless fallback: asks each question in order and validates answers with rules. No API, no cost, fully offline — but visitors must answer one question at a time.',
      badges: ['Free', 'No setup', 'Offline'],
      configFields: [],
    },
    create: () => new ScriptedProvider(),
  },
  {
    info: {
      id: 'anthropic',
      name: 'Claude',
      vendor: 'Anthropic',
      description:
        'Natural free-flowing conversation: visitors can answer several questions at once, in any order, and Claude extracts and normalises everything — including reading back names and emails for confirmation.',
      badges: ['Cloud', 'API key'],
      configFields: [
        { key: 'apiKey', label: 'API key', type: 'password', required: true },
        { key: 'model', label: 'Model', type: 'text', placeholder: 'claude-sonnet-5 (default)' },
      ],
      docsUrl: 'https://platform.claude.com/docs',
    },
    create: (config) =>
      new AnthropicProvider({ apiKey: config.apiKey, model: config.model || undefined }),
  },
  {
    info: {
      id: 'openai',
      name: 'GPT',
      vendor: 'OpenAI',
      description: 'OpenAI GPT models via the chat completions API.',
      badges: ['Cloud', 'API key'],
      configFields: [
        { key: 'apiKey', label: 'API key', type: 'password', required: true },
        { key: 'model', label: 'Model', type: 'text', placeholder: 'gpt-5.1', required: true },
      ],
      docsUrl: 'https://platform.openai.com/docs',
    },
    create: (config) =>
      new OpenAICompatProvider({
        baseUrl: 'https://api.openai.com/v1',
        apiKey: config.apiKey,
        model: config.model,
      }),
  },
  {
    info: {
      id: 'gemini',
      name: 'Gemini',
      vendor: 'Google',
      description: "Google's Gemini models, connected through their OpenAI-compatible endpoint.",
      badges: ['Cloud', 'API key'],
      configFields: [
        { key: 'apiKey', label: 'API key', type: 'password', required: true },
        { key: 'model', label: 'Model', type: 'text', placeholder: 'gemini-2.5-flash', required: true },
      ],
      docsUrl: 'https://ai.google.dev/gemini-api/docs/openai',
    },
    create: (config) =>
      new OpenAICompatProvider({
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        apiKey: config.apiKey,
        model: config.model,
      }),
  },
  {
    info: {
      id: 'openai-compatible',
      name: 'Custom / self-hosted',
      vendor: 'Bring your own',
      description:
        'Connect any endpoint that speaks the OpenAI chat protocol: llama.cpp, Ollama, vLLM, LM Studio, or a cloud gateway. Your form conversations can run entirely on your own hardware.',
      badges: ['Local or cloud', 'OpenAI-compatible'],
      configFields: [
        {
          key: 'baseUrl',
          label: 'Base URL',
          type: 'url',
          placeholder: 'http://host.docker.internal:8080/v1',
          required: true,
        },
        { key: 'model', label: 'Model name', type: 'text', placeholder: '(as expected by your server)' },
        { key: 'apiKey', label: 'API key (if required)', type: 'password' },
        {
          key: 'disableThinking',
          label: 'Disable thinking ("enable_thinking": false)',
          type: 'checkbox',
          hint:
            'Asks the server to skip reasoning/thinking tokens for faster replies. Only honoured by certain models and servers (e.g. Qwen on llama.cpp or vLLM) — others silently ignore it. Use "Test connection" to verify.',
        },
      ],
    },
    create: (config) =>
      new OpenAICompatProvider({
        baseUrl: config.baseUrl,
        apiKey: config.apiKey || undefined,
        model: config.model || undefined,
        disableThinking: config.disableThinking === 'true',
      }),
  },
];

export async function llmProviders(): Promise<LlmProviderEntry[]> {
  return hooks.applyFilters<LlmProviderEntry[]>('llm.providers', [...BUILTINS]);
}

export async function getLlmProvider(id: string): Promise<LlmProviderEntry | undefined> {
  return (await llmProviders()).find((p) => p.info.id === id);
}
