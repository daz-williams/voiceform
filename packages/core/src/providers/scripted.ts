import type {
  AIProvider,
  ChatMessage,
  ConverseResult,
  FormField,
  VoiceForm,
} from '../types.js';

/**
 * The scripted provider makes Voiceform work out of the box with no API key.
 *
 * It walks the form's fields in order, asks one question per field, and does
 * light-weight parsing/validation of each answer. Swap in an LLM provider
 * (e.g. Anthropic) for free-flowing conversation and smarter extraction.
 */
export class ScriptedProvider implements AIProvider {
  name = 'scripted';

  async converse(
    form: VoiceForm,
    messages: ChatMessage[],
    values: Record<string, unknown>
  ): Promise<ConverseResult> {
    const pending = form.fields.filter((f) => isEmpty(values[f.id]));
    const fieldUpdates: Record<string, unknown> = {};
    const last = messages[messages.length - 1];

    // If the user just answered, attribute the answer to the field we asked about.
    if (last?.role === 'user' && pending.length > 0) {
      const field = pending[0];
      const parsed = parseAnswer(field, last.content);
      if (parsed.ok) {
        fieldUpdates[field.id] = parsed.value;
        pending.shift();
      } else {
        return { reply: parsed.retryMessage, fieldUpdates, done: false };
      }
    }

    if (pending.length === 0) {
      return { reply: form.settings.completionMessage, fieldUpdates, done: true };
    }

    const next = pending[0];
    const isFirstQuestion = messages.filter((m) => m.role === 'assistant').length === 0;
    const prefix = isFirstQuestion ? `${form.settings.welcomeMessage} ` : acknowledge(last);
    return { reply: `${prefix}${questionFor(next)}`, fieldUpdates, done: false };
  }
}

function isEmpty(v: unknown): boolean {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
}

function acknowledge(last: ChatMessage | undefined): string {
  return last?.role === 'user' ? 'Got it. ' : '';
}

function questionFor(field: FormField): string {
  if (field.options?.length) {
    return `${stripPunctuation(field.label)}? Your options are: ${field.options.join(', ')}.`;
  }
  switch (field.type) {
    case 'email':
      return `What is your ${field.label.toLowerCase()}?`;
    case 'date':
      return `${stripPunctuation(field.label)}? Please give me a date.`;
    default:
      return `${stripPunctuation(field.label)}?`;
  }
}

function stripPunctuation(label: string): string {
  return label.replace(/[?:.\s]+$/, '');
}

type Parsed = { ok: true; value: unknown } | { ok: false; retryMessage: string };

function parseAnswer(field: FormField, raw: string): Parsed {
  const text = raw.trim();
  if (!text) return { ok: false, retryMessage: `Sorry, I didn't catch that. ${questionFor(field)}` };

  switch (field.type) {
    case 'email': {
      // Voice transcripts often say "at" and "dot" instead of symbols.
      const normalised = text
        .toLowerCase()
        .replace(/\s+at\s+/g, '@')
        .replace(/\s+dot\s+/g, '.')
        .replace(/\s/g, '');
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalised)) return { ok: true, value: normalised };
      return {
        ok: false,
        retryMessage: `That doesn't look like a valid email address. Could you repeat it? You can say "at" and "dot" for the symbols.`,
      };
    }
    case 'number': {
      const num = Number(text.replace(/[^\d.-]/g, ''));
      if (!Number.isNaN(num)) return { ok: true, value: num };
      return { ok: false, retryMessage: `I need a number for that one. ${questionFor(field)}` };
    }
    case 'select':
    case 'radio': {
      const match = matchOption(field.options ?? [], text);
      if (match) return { ok: true, value: match };
      return {
        ok: false,
        retryMessage: `I couldn't match that to an option. Please choose one of: ${(field.options ?? []).join(', ')}.`,
      };
    }
    case 'checkbox': {
      const options = field.options ?? [];
      const matches = options.filter((o) => text.toLowerCase().includes(o.toLowerCase()));
      if (matches.length) return { ok: true, value: matches };
      const single = matchOption(options, text);
      if (single) return { ok: true, value: [single] };
      return {
        ok: false,
        retryMessage: `I couldn't match that. You can pick one or more of: ${options.join(', ')}.`,
      };
    }
    default:
      return { ok: true, value: text };
  }
}

function matchOption(options: string[], text: string): string | undefined {
  const lower = text.toLowerCase();
  return (
    options.find((o) => o.toLowerCase() === lower) ??
    options.find((o) => lower.includes(o.toLowerCase()) || o.toLowerCase().includes(lower))
  );
}
