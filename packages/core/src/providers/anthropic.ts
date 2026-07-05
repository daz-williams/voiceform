import type { AIProvider, ChatMessage, ConverseResult, VoiceForm } from '../types.js';
import { FIRST_TURN_SEED, buildSystemPrompt, parseModelJson } from './prompt.js';

export interface AnthropicProviderOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

/**
 * LLM-powered conversation via the Anthropic API. Uses plain fetch — no SDK
 * dependency — so core stays dependency-free.
 *
 * The model is instructed to return strict JSON matching ConverseResult, which
 * lets users answer several fields in one breath ("I'm Jane Smith,
 * jane@example.com, and I'd like the refund option") and have them all
 * extracted at once.
 */
export class AnthropicProvider implements AIProvider {
  name = 'anthropic';
  private apiKey: string;
  private model: string;
  private baseUrl: string;

  constructor(opts: AnthropicProviderOptions) {
    this.apiKey = opts.apiKey;
    this.model = opts.model ?? 'claude-sonnet-5';
    this.baseUrl = opts.baseUrl ?? 'https://api.anthropic.com';
  }

  async converse(
    form: VoiceForm,
    messages: ChatMessage[],
    values: Record<string, unknown>
  ): Promise<ConverseResult> {
    const system = buildSystemPrompt(form, values);
    const apiMessages = messages.length
      ? messages
      : [{ role: 'user' as const, content: FIRST_TURN_SEED }];

    const res = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 1024,
        system,
        messages: apiMessages,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Anthropic API error ${res.status}: ${body}`);
    }

    const data = (await res.json()) as { content: Array<{ type: string; text?: string }> };
    const text = data.content.find((b) => b.type === 'text')?.text ?? '';
    return parseModelJson(text);
  }
}
