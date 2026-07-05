import type {
  AIProvider,
  ChatMessage,
  ConverseResult,
  FormField,
  VoiceForm,
} from '../types.js';
import {
  isAskableField,
  isEmptyValue,
  isFieldVisible,
  ratingMax,
  validateFieldValue,
} from '../fields.js';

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
    // Only ask about visible, askable, still-empty fields — conditions are
    // re-evaluated every turn, so answers can reveal follow-up questions.
    const askable = (vals: Record<string, unknown>) =>
      form.fields.filter(
        (f) => isAskableField(f) && isFieldVisible(f, vals) && isEmptyValue(vals[f.id])
      );

    let pending = askable(values);
    const fieldUpdates: Record<string, unknown> = {};
    const last = messages[messages.length - 1];

    // If the user just answered, attribute the answer to the field we asked about.
    if (last?.role === 'user' && pending.length > 0) {
      const field = pending[0];
      const parsed = parseAnswer(field, last.content);
      if (parsed.ok) {
        fieldUpdates[field.id] = parsed.value;
        pending = askable({ ...values, ...fieldUpdates });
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
    // Speak any statements sitting between the previous answer and the next
    // question — "the AI says something without asking".
    const statements = statementsBefore(form, next, { ...values, ...fieldUpdates });
    return {
      reply: `${prefix}${statements}${questionFor(next)}`,
      fieldUpdates,
      done: false,
    };
  }
}

/** Statement fields directly preceding `next` (skipping sections/hidden). */
function statementsBefore(
  form: VoiceForm,
  next: FormField,
  values: Record<string, unknown>
): string {
  const idx = form.fields.indexOf(next);
  const lines: string[] = [];
  for (let i = idx - 1; i >= 0; i--) {
    const f = form.fields[i];
    if (f.type === 'statement') {
      if (isFieldVisible(f, values)) lines.unshift(f.label);
      continue;
    }
    if (f.type === 'section' || f.type === 'hidden') continue;
    break; // stop at the previous real question
  }
  return lines.length ? `${lines.join(' ')} ` : '';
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
    case 'rating':
      return `${stripPunctuation(field.label)}? Give me a number from 1 to ${ratingMax(field)}.`;
    case 'yesno':
      return `${stripPunctuation(field.label)}? Yes or no.`;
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
      const num = parseSpokenNumber(text);
      if (num === undefined) {
        return { ok: false, retryMessage: `I need a number for that one. ${questionFor(field)}` };
      }
      const err = validateFieldValue(field, num);
      if (err) return { ok: false, retryMessage: `${err} ${questionFor(field)}` };
      return { ok: true, value: num };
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
    case 'rating': {
      const num = parseSpokenNumber(text);
      if (num === undefined) {
        return { ok: false, retryMessage: `I need a number from 1 to ${ratingMax(field)}.` };
      }
      const err = validateFieldValue(field, num);
      if (err) return { ok: false, retryMessage: `${err} ${questionFor(field)}` };
      return { ok: true, value: num };
    }
    case 'yesno': {
      const lower = text.toLowerCase();
      if (/\b(yes|yeah|yep|sure|correct|absolutely|of course|definitely)\b/.test(lower)) {
        return { ok: true, value: 'Yes' };
      }
      if (/\b(no|nope|nah|negative|don't|do not)\b/.test(lower)) {
        return { ok: true, value: 'No' };
      }
      return { ok: false, retryMessage: `Sorry — is that a yes or a no?` };
    }
    default: {
      const err = validateFieldValue(field, text);
      if (err) return { ok: false, retryMessage: `${err} ${questionFor(field)}` };
      return { ok: true, value: text };
    }
  }
}

/** "4", "four stars", "a ten" → number; undefined when there's no number. */
function parseSpokenNumber(text: string): number | undefined {
  const digits = text.match(/-?\d+(\.\d+)?/);
  if (digits) return Number(digits[0]);
  const WORDS: Record<string, number> = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  };
  for (const word of text.toLowerCase().split(/[^a-z]+/)) {
    if (word in WORDS) return WORDS[word];
  }
  return undefined;
}

function matchOption(options: string[], text: string): string | undefined {
  const lower = text.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  if (!lower) return undefined;

  const exact =
    options.find((o) => o.toLowerCase() === lower) ??
    options.find((o) => lower.includes(o.toLowerCase()) || o.toLowerCase().includes(lower));
  if (exact) return exact;

  // Fuzzy fallback for voice transcripts: "Law" or "Loo" should match "Low".
  // Accept the closest option when it's clearly closer than the runner-up.
  const scored = options
    .map((o) => ({ option: o, distance: levenshtein(lower, o.toLowerCase()) }))
    .sort((a, b) => a.distance - b.distance);
  const [best, second] = scored;
  const tolerance = Math.max(1, Math.floor(best.option.length / 3));
  if (
    best.distance <= tolerance &&
    best.distance < best.option.length &&
    (!second || second.distance > best.distance)
  ) {
    return best.option;
  }
  return undefined;
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[a.length][b.length];
}
