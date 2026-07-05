import type { AIProvider, ChatMessage, ConverseResult, VoiceForm } from '../types.js';
import { FIRST_TURN_SEED, buildSystemPrompt, parseModelJson } from './prompt.js';

export interface OpenAICompatOptions {
  /** e.g. https://api.openai.com/v1 or http://localhost:8080/v1 */
  baseUrl: string;
  apiKey?: string;
  model?: string;
  /**
   * Sends chat_template_kwargs {"enable_thinking": false} with each request.
   * Honoured by some servers/models (e.g. Qwen on llama.cpp/vLLM); silently
   * ignored by others — use ProbeResult.thinking to check what happened.
   */
  disableThinking?: boolean;
}

export interface ProbeResult {
  ok: boolean;
  latencyMs: number;
  /** What the model replied to the test prompt. */
  reply: string;
  /** 'detected' if the response carried reasoning output, 'none' otherwise. */
  thinking: 'detected' | 'none';
  error?: string;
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
    const apiMessages = [
      { role: 'system', content: buildSystemPrompt(form, values) },
      ...(messages.length ? messages : [{ role: 'user' as const, content: FIRST_TURN_SEED }]),
    ];
    const message = await this.chat(apiMessages, 2048);
    return parseModelJson(message.content ?? '');
  }

  /**
   * Connection test: cheap round-trip that reports latency and whether the
   * model produced reasoning/thinking output (visible when the server
   * separates it, e.g. llama.cpp/vLLM reasoning_content, or inline <think>).
   */
  async probe(): Promise<ProbeResult> {
    const start = Date.now();
    try {
      const message = await this.chat(
        [{ role: 'user', content: 'Reply with exactly the word: pong' }],
        512
      );
      const reasoning = (message.reasoning_content ?? message.reasoning ?? '').trim();
      const content = (message.content ?? '').trim();
      const thinking = reasoning || /<think>[\s\S]*?\S/.test(content) ? 'detected' : 'none';
      return {
        ok: true,
        latencyMs: Date.now() - start,
        reply: content.replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim().slice(0, 120),
        thinking,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        reply: '',
        thinking: 'none',
        error: String((err as Error).message ?? err).slice(0, 300),
      };
    }
  }

  private async chat(
    messages: Array<{ role: string; content: string }>,
    maxTokens: number
  ): Promise<{ content?: string; reasoning_content?: string; reasoning?: string }> {
    const baseUrl = this.opts.baseUrl.replace(/\/$/, '');
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.opts.apiKey) headers.authorization = `Bearer ${this.opts.apiKey}`;

    const body: Record<string, unknown> = {
      messages,
      max_tokens: maxTokens,
      temperature: 0.2,
    };
    if (this.opts.model) body.model = this.opts.model;
    if (this.opts.disableThinking) body.chat_template_kwargs = { enable_thinking: false };

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`LLM endpoint error ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string; reasoning?: string } }>;
    };
    return data.choices?.[0]?.message ?? {};
  }
}
