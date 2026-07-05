/**
 * Speech provider system — the marketplace for STT (speech-to-text) and TTS
 * (text-to-speech) engines.
 *
 * Every provider ships a descriptor (what the admin marketplace renders) and,
 * for server-side providers, an implementation. Plugins add their own vendors
 * through the 'speech.providers' filter:
 *
 *   hooks.addFilter('speech.providers', (providers) => [...providers, myProvider])
 */

export type SpeechKind = 'stt' | 'tts';

export interface SpeechConfigField {
  key: string;
  label: string;
  /** checkbox fields store 'true' or '' in the config map. */
  type: 'text' | 'password' | 'url' | 'checkbox';
  placeholder?: string;
  /** Provider can't be activated until this field has a value. */
  required?: boolean;
  /** Small caveat/help text rendered under the field. */
  hint?: string;
}

export interface SpeechProviderInfo {
  id: string;
  kind: SpeechKind;
  name: string;
  vendor: string;
  description: string;
  /** Marketplace badges, e.g. ['Free', 'Local'] or ['Cloud', 'API key']. */
  badges: string[];
  configFields: SpeechConfigField[];
  docsUrl?: string;
  /**
   * false = runs entirely in the visitor's browser (no server round-trip).
   * true  = the widget sends audio/text to the Voiceform server.
   */
  serverSide: boolean;
}

export interface SttImplementation {
  /**
   * context, when present, is the conversational moment the audio answers
   * (e.g. the question just asked, including its options). Providers should
   * use it to bias transcription — it dramatically improves accuracy on
   * short answers like "Low" or option names.
   */
  transcribe(
    audio: Uint8Array,
    mimeType: string,
    config: Record<string, string>,
    context?: string
  ): Promise<string>;
}

export interface TtsImplementation {
  synthesize(
    text: string,
    config: Record<string, string>
  ): Promise<{ audio: Uint8Array; mimeType: string }>;
}

export interface SpeechProvider {
  info: SpeechProviderInfo;
  stt?: SttImplementation;
  tts?: TtsImplementation;
}

/** Stored per kind in settings: which provider is active and its config. */
export interface SpeechSelection {
  provider: string;
  config: Record<string, string>;
}

/** What the widget needs to know — never includes secrets. */
export interface PublicSpeechConfig {
  stt: 'browser' | 'server';
  tts: 'browser' | 'server';
}
