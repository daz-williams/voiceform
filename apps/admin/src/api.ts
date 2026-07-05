import type { LlmProviderInfo, SpeechProviderInfo, Submission, VoiceForm } from '@voiceform/core';

export type FormWithCount = VoiceForm & { submissionCount?: number };

export type SpeechProviderCard = SpeechProviderInfo & {
  active: boolean;
  configured?: boolean;
  hasSecrets: boolean;
  config: Record<string, string>;
};

export type LlmProviderCard = LlmProviderInfo & {
  active: boolean;
  hasSecrets: boolean;
  config: Record<string, string>;
};

export type LlmTestResult = {
  ok: boolean;
  latencyMs?: number;
  reply?: string;
  thinking?: 'detected' | 'none' | 'n/a';
  error?: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { 'content-type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as any).error || `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  listForms: () => request<FormWithCount[]>('/forms'),
  getForm: (id: string) => request<VoiceForm>(`/forms/${encodeURIComponent(id)}`),
  createForm: (data: Partial<VoiceForm>) =>
    request<VoiceForm>('/forms', { method: 'POST', body: JSON.stringify(data) }),
  updateForm: (id: string, data: Partial<VoiceForm>) =>
    request<VoiceForm>(`/forms/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteForm: (id: string) =>
    request<void>(`/forms/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listSubmissions: (formId: string) =>
    request<Submission[]>(`/forms/${encodeURIComponent(formId)}/submissions`),
  getSpeechProviders: () => request<{ stt: SpeechProviderCard[]; tts: SpeechProviderCard[] }>('/speech/providers'),
  saveSpeech: (kind: 'stt' | 'tts', provider: string, config: Record<string, string>) =>
    request<{ ok: boolean }>(`/speech/${kind}`, {
      method: 'PUT',
      body: JSON.stringify({ provider, config }),
    }),
  getLlmProviders: () => request<LlmProviderCard[]>('/llm/providers'),
  saveLlm: (provider: string, config: Record<string, string>) =>
    request<{ ok: boolean }>('/llm', { method: 'PUT', body: JSON.stringify({ provider, config }) }),
  testLlm: (provider: string, config: Record<string, string>) =>
    request<LlmTestResult>('/llm/test', {
      method: 'POST',
      body: JSON.stringify({ provider, config }),
    }),
  getSettings: () => request<Record<string, string | boolean>>('/settings'),
  saveSettings: (settings: Record<string, string>) =>
    request<{ ok: boolean }>('/settings', { method: 'PUT', body: JSON.stringify(settings) }),
};
