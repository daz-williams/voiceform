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
  | 'checkbox'
  | 'rating' // 1..N stars (N from validation.max, default 5)
  | 'yesno' // "Yes" | "No"
  | 'url'
  | 'hidden' // never asked or shown; prefilled via embed/query params
  | 'section' // visual/conversational break — no value
  | 'statement'; // the assistant says this without asking anything — no value

/** When a field should be asked/shown, based on an earlier answer. */
export interface FieldCondition {
  /** The id of the field whose value drives the condition. */
  field: string;
  op: 'equals' | 'not-equals' | 'contains' | 'filled' | 'empty';
  value?: string;
}

export interface FieldValidation {
  /** Regular expression the (string) value must match. */
  pattern?: string;
  /** Minimum for numbers/ratings, minimum length for text. */
  min?: number;
  /** Maximum for numbers/ratings, maximum length for text. */
  max?: number;
  /** Shown/spoken when the value doesn't pass. */
  message?: string;
}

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
  /** Conditional logic: only ask/show when this condition holds. */
  showIf?: FieldCondition;
  /** Validation rules enforced by both the UI and the AI. */
  validation?: FieldValidation;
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
  /** Base font size, e.g. "14px". */
  fontSize?: string;
  /** Vertical rhythm of the form panel. */
  spacing?: 'compact' | 'cozy' | 'spacious';
  /** Depth of the widget's drop shadow. */
  shadow?: 'none' | 'soft' | 'strong';
  mutedColor?: string;
  errorColor?: string;
  successColor?: string;
  /** Where the logo sits in the form header. */
  logoPosition?: 'left' | 'center';
  /** Logo height, e.g. "36px". */
  logoSize?: string;
  /** Company/brand name shown to the right of the logo. */
  brandName?: string;
  /** Show the "Powered by Voiceform" note. */
  poweredBy?: boolean;
}

/** How the form and the AI assistant share the screen. */
export type LayoutMode =
  | 'split-horizontal' // 50/50, form left, assistant right (the classic)
  | 'split-vertical' // form above, assistant below
  | 'form-dominant' // 75/25
  | 'assistant-dominant' // 25/75
  | 'floating-chat' // 100% form; assistant is a floating launcher bubble
  | 'fullscreen-chat'; // assistant fills the widget; form appears as a summary

export interface ThemeLayout {
  mode: LayoutMode;
  /** How the widget behaves on small screens. */
  mobile: 'stack' | 'bubble';
}

/** Appearance and behaviour of the assistant panel. */
export interface AiPanelSettings {
  /** Show the animated voice orb. */
  orb: boolean;
  /** Legacy CSS orb style. Kept for back-compat and as the reduced-motion
   *  fallback; new selections go through `visualId` (the four CSS orbs are
   *  themselves registered as built-in visuals: pulse/ring/wave/minimal). */
  orbStyle: 'pulse' | 'ring' | 'wave' | 'minimal';
  /** Selected Voice Visual id. When unset the widget derives one from
   *  `orb`/`orbStyle` so existing themes keep their look. */
  visualId?: string;
  /** Resolved values for the selected visual's `settings` schema. */
  visualSettings?: Record<string, unknown>;
  /** Orb diameter in px. */
  orbSize: number;
  /** Show the running transcript of the current session in voice mode. */
  showTranscript: boolean;
  /** Show the assistant's spoken replies as text captions. */
  captions: boolean;
  /** Display name for the assistant (shown above the panel when set). */
  assistantName?: string;
}

/**
 * A first-class, reusable theme — WordPress-style: one theme, many forms.
 * `tokens` carries the design tokens (colors, type, shape); `layout` and
 * `aiPanel` carry structural presentation. The whole document is plain JSON:
 * exportable, diffable, and hand-editable.
 */
/** The editable body of a theme — what a Customizer draft snapshots. */
export type ThemeDraft = Pick<
  Theme,
  'name' | 'description' | 'tokens' | 'layout' | 'aiPanel' | 'customCss'
>;

export interface Theme {
  id: string;
  name: string;
  description?: string;
  tokens: FormTheme;
  layout: ThemeLayout;
  aiPanel: AiPanelSettings;
  /** Escape hatch: raw CSS injected into the widget, scoped by .vf- prefixes. */
  customCss?: string;
  /**
   * Saved-but-unpublished Customizer changes. Never rendered to visitors —
   * publishing copies it over the live fields and clears it.
   */
  draft?: ThemeDraft;
  /** Starter this theme was created from — what "Reset to defaults" restores. */
  origin?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Everything the widget needs to render — the server resolves the form's
 * linked theme (plus per-form overrides) into this and attaches it to the
 * public form payload, so the widget never joins forms to themes itself.
 */
export interface Presentation {
  tokens: FormTheme;
  layout: ThemeLayout;
  aiPanel: AiPanelSettings;
  customCss?: string;
}

export type InputMode = 'voice' | 'chat' | 'both';

/** How the assistant carries itself in this form's conversations. */
export interface Persona {
  tone?: 'neutral' | 'professional' | 'friendly' | 'playful';
  /** BCP-47-ish language the assistant should speak, e.g. "en", "de". */
  language?: string;
  /** Free-form additions to the system prompt. */
  instructions?: string;
}

export interface FormSettings {
  /** Which interaction methods the visitor can use. */
  inputMode: InputMode;
  welcomeMessage: string;
  completionMessage: string;
  persona?: Persona;
  /** Render one section per page (Typeform-style steps) instead of one long form. */
  multiPage?: boolean;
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
  /**
   * Legacy embedded tokens — used only when `themeId` is unset. New forms
   * should link a first-class Theme instead.
   */
  theme: FormTheme;
  /** Link to a first-class Theme. The theme wins over the embedded `theme`. */
  themeId?: string;
  /** Per-form tweaks layered on top of the linked theme. */
  themeOverrides?: Partial<Presentation> & { tokens?: Partial<FormTheme> };
  settings: FormSettings;
  /** Archived forms are hidden in the admin and stop accepting responses. */
  archived?: boolean;
  /** Resolved presentation, attached by the server on public reads. */
  presentation?: Presentation;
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
  primaryColor: '#3984DB',
  backgroundColor: '#0F1117',
  surfaceColor: '#1A1D27',
  textColor: '#F2F3F7',
  fontFamily: "'Inter', system-ui, sans-serif",
  borderRadius: '14px',
};

export const DEFAULT_LAYOUT: ThemeLayout = {
  mode: 'split-horizontal',
  mobile: 'stack',
};

export const DEFAULT_AI_PANEL: AiPanelSettings = {
  orb: true,
  orbStyle: 'pulse',
  orbSize: 180,
  showTranscript: false,
  captions: true,
};

/**
 * Resolve what the widget should render for a form: linked theme when present,
 * legacy embedded tokens otherwise, per-form overrides layered on top.
 * Pure so the server and any host app can share it.
 */
export function resolvePresentation(form: VoiceForm, theme?: Theme): Presentation {
  const base: Presentation = theme
    ? {
        tokens: { ...DEFAULT_THEME, ...theme.tokens },
        layout: { ...DEFAULT_LAYOUT, ...theme.layout },
        aiPanel: { ...DEFAULT_AI_PANEL, ...theme.aiPanel },
        customCss: theme.customCss,
      }
    : {
        tokens: { ...DEFAULT_THEME, ...form.theme },
        layout: { ...DEFAULT_LAYOUT },
        aiPanel: { ...DEFAULT_AI_PANEL },
      };
  const o = form.themeOverrides;
  if (!o) return base;
  return {
    tokens: { ...base.tokens, ...(o.tokens ?? {}) },
    layout: { ...base.layout, ...(o.layout ?? {}) },
    aiPanel: { ...base.aiPanel, ...(o.aiPanel ?? {}) },
    customCss: o.customCss ?? base.customCss,
  };
}

export const DEFAULT_SETTINGS: FormSettings = {
  inputMode: 'both',
  welcomeMessage:
    "Hi! I'm here to fill this form in for you — just answer my questions out loud, or type if you prefer.",
  completionMessage: "That's everything — your form has been submitted. Thank you!",
  voice: { rate: 1, pitch: 1 },
  destinations: { database: true },
};
