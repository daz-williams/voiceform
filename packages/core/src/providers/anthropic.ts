import type { AIProvider, ChatMessage, ConverseResult, VoiceForm } from '../types.js';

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
      : [{ role: 'user' as const, content: '(The visitor has just opened the form. Greet them and ask the first question.)' }];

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

function buildSystemPrompt(form: VoiceForm, values: Record<string, unknown>): string {
  const fieldLines = form.fields
    .map((f) => {
      const parts = [`- id: "${f.id}" | label: "${f.label}" | type: ${f.type}`];
      if (f.required) parts.push('required');
      if (f.options?.length) parts.push(`options: [${f.options.join(', ')}]`);
      if (f.aiHint) parts.push(`hint: ${f.aiHint}`);
      return parts.join(' | ');
    })
    .join('\n');

  return `You are Voiceform, a warm and efficient assistant that fills in a web form by having a natural conversation with the visitor. The conversation may be spoken aloud, so keep replies short (one or two sentences), conversational, and free of markdown, emoji, or lists.

FORM: "${form.name}"${form.description ? ` — ${form.description}` : ''}

FIELDS:
${fieldLines}

VALUES COLLECTED SO FAR:
${JSON.stringify(values, null, 2)}

RULES:
1. Ask about one thing at a time, but if the visitor volunteers several answers at once, extract them all.
2. Normalise values to the field type: emails as valid addresses (visitors may say "at"/"dot"), numbers as numbers, dates as ISO YYYY-MM-DD, select/radio values must exactly match one of the listed options, checkbox values are arrays of matching options.
3. If an answer is ambiguous or invalid, ask a brief clarifying question instead of guessing.
4. When every required field has a value, set "done" to true and make "reply" this exact completion message: "${form.settings.completionMessage}"
5. Your first message should incorporate this greeting: "${form.settings.welcomeMessage}"

Respond ONLY with a JSON object, no other text:
{"reply": "<what you say next>", "fieldUpdates": {"<field id>": <value>, ...}, "done": <boolean>}`;
}

export function parseModelJson(text: string): ConverseResult {
  // Tolerate accidental code fences or preamble around the JSON object.
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`Model did not return JSON: ${text.slice(0, 200)}`);
  const parsed = JSON.parse(match[0]) as Partial<ConverseResult>;
  return {
    reply: typeof parsed.reply === 'string' ? parsed.reply : '',
    fieldUpdates:
      parsed.fieldUpdates && typeof parsed.fieldUpdates === 'object' ? parsed.fieldUpdates : {},
    done: Boolean(parsed.done),
  };
}
