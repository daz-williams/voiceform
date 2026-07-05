import type { FieldCondition, FormField, VoiceForm } from './types.js';

/**
 * Shared field logic — conditional visibility, validation, and completeness —
 * used identically by the widget, the server, and the AI providers so the UI
 * and the conversation never disagree about what's required.
 */

/** Types that collect a value from the visitor. */
export function isInputField(field: FormField): boolean {
  return field.type !== 'section' && field.type !== 'statement';
}

/** Types the visitor is asked about (input fields that aren't hidden). */
export function isAskableField(field: FormField): boolean {
  return isInputField(field) && field.type !== 'hidden';
}

export function isEmptyValue(v: unknown): boolean {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
}

/** Evaluate a field's showIf condition against the values collected so far. */
export function isFieldVisible(field: FormField, values: Record<string, unknown>): boolean {
  if (!field.showIf) return true;
  return conditionHolds(field.showIf, values);
}

export function conditionHolds(cond: FieldCondition, values: Record<string, unknown>): boolean {
  const actual = values[cond.field];
  const actualText = Array.isArray(actual) ? actual.join(', ') : String(actual ?? '');
  const expected = (cond.value ?? '').toLowerCase();
  switch (cond.op) {
    case 'filled':
      return !isEmptyValue(actual);
    case 'empty':
      return isEmptyValue(actual);
    case 'equals':
      return actualText.toLowerCase() === expected;
    case 'not-equals':
      return actualText.toLowerCase() !== expected;
    case 'contains':
      return actualText.toLowerCase().includes(expected);
    default:
      return true;
  }
}

/**
 * Validate a single value against the field's rules.
 * Returns an error message to show/speak, or null when the value passes.
 */
export function validateFieldValue(field: FormField, value: unknown): string | null {
  if (isEmptyValue(value)) return null; // emptiness is the required-check's job
  const v = field.validation;
  const custom = v?.message;

  if (field.type === 'rating' || field.type === 'number') {
    const num = Number(value);
    if (Number.isNaN(num)) return custom ?? 'That needs to be a number.';
    const min = v?.min ?? (field.type === 'rating' ? 1 : undefined);
    const max = v?.max ?? (field.type === 'rating' ? 5 : undefined);
    if (min !== undefined && num < min) return custom ?? `That needs to be at least ${min}.`;
    if (max !== undefined && num > max) return custom ?? `That can be at most ${max}.`;
    return null;
  }

  const text = String(value);
  if (field.type === 'url' && !/^(https?:\/\/)?[^\s.]+\.[^\s]{2,}$/i.test(text)) {
    return custom ?? "That doesn't look like a web address.";
  }
  if (v?.min !== undefined && text.length < v.min) {
    return custom ?? `That needs to be at least ${v.min} characters.`;
  }
  if (v?.max !== undefined && text.length > v.max) {
    return custom ?? `That can be at most ${v.max} characters.`;
  }
  if (v?.pattern) {
    try {
      if (!new RegExp(v.pattern).test(text)) return custom ?? "That doesn't match the expected format.";
    } catch {
      /* invalid pattern in the form definition — don't punish the visitor */
    }
  }
  return null;
}

/** The maximum rating for a rating field. */
export function ratingMax(field: FormField): number {
  return field.validation?.max ?? 5;
}

/**
 * Is the form complete? Every *visible* required input field has a valid
 * value. Hidden-by-condition fields never block submission.
 */
export function isFormComplete(form: VoiceForm, values: Record<string, unknown>): boolean {
  return form.fields
    .filter((f) => isInputField(f) && f.required && isFieldVisible(f, values))
    .every((f) => !isEmptyValue(values[f.id]) && validateFieldValue(f, values[f.id]) === null);
}

/** Progress as (answered, total) over visible required+optional input fields. */
export function formProgress(form: VoiceForm, values: Record<string, unknown>): [number, number] {
  const visible = form.fields.filter((f) => isAskableField(f) && isFieldVisible(f, values));
  const answered = visible.filter((f) => !isEmptyValue(values[f.id])).length;
  return [answered, visible.length];
}
