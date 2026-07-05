import type { Submission, VoiceForm } from './types.js';
import type { SpeechConfigField } from './speech.js';

/**
 * Destinations — where submissions go. Same marketplace pattern as LLM and
 * speech providers: cards with config fields, enabled per form, extendable by
 * plugins via the `destinations.providers` filter.
 */

export interface DestinationProviderInfo {
  id: string;
  name: string;
  vendor: string;
  description: string;
  badges: string[];
  configFields: SpeechConfigField[];
  docsUrl?: string;
  /** Always-on providers (the database) render without an enable toggle. */
  alwaysOn?: boolean;
}

/** A form's per-destination setting. */
export interface DestinationSelection {
  id: string;
  enabled: boolean;
  config: Record<string, string>;
}

export interface DeliveryContext {
  form: VoiceForm;
  submission: Submission;
  config: Record<string, string>;
}

export interface DestinationEntry {
  info: DestinationProviderInfo;
  /** Deliver one submission. Throw to signal failure (the engine retries). */
  deliver?: (ctx: DeliveryContext) => Promise<void>;
}

/** One delivery attempt's outcome, recorded per destination per submission. */
export interface DeliveryRecord {
  id: string;
  formId: string;
  submissionId: string;
  provider: string;
  status: 'ok' | 'failed';
  attempts: number;
  error?: string;
  createdAt: string;
}

/**
 * Apply an optional field mapping ({"form_field":"Destination Name"}) to
 * submission values — lets a destination receive its own column names.
 */
export function applyFieldMapping(
  values: Record<string, unknown>,
  mappingJson?: string
): Record<string, unknown> {
  if (!mappingJson?.trim()) return values;
  try {
    const mapping = JSON.parse(mappingJson) as Record<string, string>;
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(values)) {
      out[mapping[key] ?? key] = value;
    }
    return out;
  } catch {
    return values; // bad mapping JSON — deliver unmapped rather than dropping
  }
}
