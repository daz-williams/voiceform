/**
 * Core data model for Voiceform.
 *
 * A VoiceForm is a plain JSON document — easy to store anywhere, export,
 * version-control, and hand to an AI model as context.
 */

export type FieldType =
  | 'text'
  | 'email'
  | 'phone'
  | 'number'
  | 'date'
  | 'textarea'
  | 'select'
  | 'radio'
  | 'checkbox';

export interface FormField {
  /** Machine key used in submissions, e.g. "full_name". */
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder?: string;
  /** Options for select / radio / checkbox fields. */
  options?: string[];
  /** Extra guidance for the AI when asking about this field. */
  aiHint?: string;
}

export interface FormTheme {
  primaryColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  fontFamily: string;
  borderRadius: string;
  logoUrl?: string;
  /** Name of an installed theme preset this was derived from. */
  preset?: string;
}

export type InputMode = 'voice' | 'chat' | 'both';

export interface FormSettings {
  /** Which interaction methods the visitor can use. */
  inputMode: InputMode;
  welcomeMessage: string;
  completionMessage: string;
  /** Browser text-to-speech tuning. */
  voice: { rate: number; pitch: number; voiceName?: string };
  destinations: {
    /** Always available: store submissions in the local database. */
    database: boolean;
    /** Email address to notify (delivery is provided by a plugin). */
    email?: string;
    /** URL that receives a JSON POST for every submission. */
    webhookUrl?: string;
  };
}

export interface VoiceForm {
  id: string;
  name: string;
  description?: string;
  fields: FormField[];
  theme: FormTheme;
  settings: FormSettings;
  createdAt: string;
  updatedAt: string;
}

export interface Submission {
  id: string;
  formId: string;
  values: Record<string, unknown>;
  /** Full conversation transcript that produced the submission. */
  transcript: ChatMessage[];
  createdAt: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** What the AI returns after each conversational turn. */
export interface ConverseResult {
  /** The assistant's next utterance (spoken aloud and/or shown as a bubble). */
  reply: string;
  /** Field values the AI extracted from the user's answer this turn. */
  fieldUpdates: Record<string, unknown>;
  /** True when every required field is filled and the form is ready to submit. */
  done: boolean;
}

/**
 * An AI provider turns (form, conversation, current values) into the next
 * conversational move. Implement this interface to plug in any model.
 */
export interface AIProvider {
  name: string;
  converse(
    form: VoiceForm,
    messages: ChatMessage[],
    values: Record<string, unknown>
  ): Promise<ConverseResult>;
}

export const DEFAULT_THEME: FormTheme = {
  primaryColor: '#6C5CE7',
  backgroundColor: '#0F1117',
  surfaceColor: '#1A1D27',
  textColor: '#F2F3F7',
  fontFamily: "'Inter', system-ui, sans-serif",
  borderRadius: '14px',
};

export const DEFAULT_SETTINGS: FormSettings = {
  inputMode: 'both',
  welcomeMessage:
    "Hi! I'm here to fill this form in for you — just answer my questions out loud, or type if you prefer.",
  completionMessage: "That's everything — your form has been submitted. Thank you!",
  voice: { rate: 1, pitch: 1 },
  destinations: { database: true },
};
