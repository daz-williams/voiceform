import type { AIProvider, ChatMessage, ConverseResult, VoiceForm } from '../types.js';
import { FIRST_TURN_SEED, buildSystemPrompt, parseModelJson } from './prompt.js';

export interface OpenAICompatOptions {
  /** e.g. https://api.openai.com/v1 or http://localhost:8080/v1 */
  baseUrl: string;
  apiKey?: string;
  model?: string;
}

/**
 * Speaks the OpenAI chat-completions protocol — the lingua franca of LLM
 * serving. One implementation covers OpenAI itself, Google Gemini's
 * compatibility endpoint, and every self-hosted server (llama.cpp, Ollama,
 * vLLM, LM Studio, ...). This is how "bring your own model" works.
 */
export class OpenAICompatProvider implements AIProvider {
  name = 'openai-compatible';
  private opts: OpenAICompatOptions;

  constructor(opts: OpenAICompatOptions) {
    this.opts = opts;
    if (opts.baseUrl.includes('api.openai.com')) this.name = 'openai';
  }

  async converse(
    form: VoiceForm,
    messages: ChatMessage[],
    values: Record<string, unknown>
  ): Promise<ConverseResult> {
    const baseUrl = this.opts.baseUrl.replace(/\/$/, '');
    const apiMessages = [
      { role: 'system', content: buildSystemPrompt(form, values) },
      ...(messages.length ? messages : [{ role: 'user' as const, content: FIRST_TURN_SEED }]),
    ];

    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.opts.apiKey) headers.authorization = `Bearer ${this.opts.apiKey}`;

    const body: Record<string, unknown> = {
      messages: apiMessages,
      max_tokens: 2048,
      temperature: 0.2,
    };
    if (this.opts.model) body.model = this.opts.model;

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`LLM endpoint error ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    return parseModelJson(text);
  }
}
