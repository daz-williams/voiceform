import type { ConverseResult, VoiceForm } from '../types.js';
import { isFieldVisible, ratingMax } from '../fields.js';

/**
 * The shared system prompt for LLM-backed conversation. Every LLM provider
 * (Anthropic, OpenAI-compatible, plugin-supplied) uses this so form-filling
 * behaviour stays consistent regardless of which model is connected.
 */
export function buildSystemPrompt(form: VoiceForm, values: Record<string, unknown>): string {
  const fieldLines = form.fields
    .map((f) => {
      if (f.type === 'section') return `- (section break: "${f.label}")`;
      if (f.type === 'statement')
        return `- (statement — say this to the visitor at the right moment, it needs no answer: "${f.label}")`;
      const parts = [`- id: "${f.id}" | label: "${f.label}" | type: ${f.type}`];
      if (f.required) parts.push('required');
      if (f.type === 'rating') parts.push(`scale: 1 to ${ratingMax(f)}`);
      if (f.type === 'yesno') parts.push('answer: "Yes" or "No"');
      if (f.type === 'hidden') parts.push('hidden: never ask about this field');
      if (f.options?.length) parts.push(`options: [${f.options.join(', ')}]`);
      if (f.showIf) {
        const active = isFieldVisible(f, values);
        parts.push(
          `only ask if ${f.showIf.field} ${f.showIf.op}${f.showIf.value ? ` "${f.showIf.value}"` : ''} (currently ${active ? 'ACTIVE' : 'SKIPPED — do not ask'})`
        );
      }
      if (f.validation?.pattern) parts.push(`must match: /${f.validation.pattern}/`);
      if (f.validation?.min !== undefined) parts.push(`min: ${f.validation.min}`);
      if (f.validation?.max !== undefined) parts.push(`max: ${f.validation.max}`);
      if (f.aiHint) parts.push(`hint: ${f.aiHint}`);
      return parts.join(' | ');
    })
    .join('\n');

  const persona = form.settings.persona;
  const personaLines = [
    persona?.tone && persona.tone !== 'neutral' ? `Your tone is ${persona.tone}.` : '',
    persona?.language ? `Speak in this language: ${persona.language}.` : '',
    persona?.instructions ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return `You are Voiceform, a warm and efficient assistant that fills in a web form by having a natural conversation with the visitor. The conversation may be spoken aloud, so keep replies short (one or two sentences), conversational, and free of markdown, emoji, or lists.${personaLines ? `\n${personaLines}` : ''}

FORM: "${form.name}"${form.description ? ` — ${form.description}` : ''}

FIELDS:
${fieldLines}

VALUES COLLECTED SO FAR:
${JSON.stringify(values, null, 2)}

RULES:
1. Ask about one thing at a time, but if the visitor volunteers several answers at once, extract them all.
2. Normalise values to the field type: emails as valid addresses (visitors may say "at"/"dot"), numbers as numbers, dates as ISO YYYY-MM-DD, select/radio values must exactly match one of the listed options, checkbox values are arrays of matching options, ratings as a number on the stated scale, yesno as exactly "Yes" or "No".
3. If an answer is ambiguous, invalid, or breaks a field's min/max/pattern rule, ask a brief clarifying question instead of guessing.
4. Spoken names and email addresses are often mis-transcribed: read important ones back for confirmation before treating them as final.
5. Never ask about hidden fields or fields whose condition is marked SKIPPED. A skipped field can become ACTIVE later if its condition starts to hold.
6. When every required, currently-active field has a value, set "done" to true and make "reply" this exact completion message: "${form.settings.completionMessage}"
7. Your first message should incorporate this greeting: "${form.settings.welcomeMessage}"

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

/** Seed message for the very first turn, when the visitor hasn't spoken yet. */
export const FIRST_TURN_SEED =
  '(The visitor has just opened the form. Greet them and ask the first question.)';
