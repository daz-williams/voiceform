import type { LlmProviderInfo, SpeechProviderInfo, Submission, Theme, VoiceForm } from '@voiceform/core';

export type StarterTheme = Omit<Theme, 'createdAt' | 'updatedAt'>;

export type ThemesIndex = {
  themes: Theme[];
  starters: StarterTheme[];
  defaultThemeId: string | null;
};

export type FormTemplate = {
  id: string;
  name: string;
  description: string;
  fields: unknown[];
};

export type DestinationCard = {
  id: string;
  name: string;
  vendor: string;
  description: string;
  badges: string[];
  configFields: Array<{ key: string; label: string; type: string; required?: boolean; placeholder?: string; hint?: string }>;
  docsUrl?: string;
  alwaysOn?: boolean;
  enabled: boolean;
  config: Record<string, string>;
  hasSecrets: boolean;
};

export type DeliveryRecord = {
  id: string;
  formId: string;
  submissionId: string;
  provider: string;
  status: 'ok' | 'failed';
  attempts: number;
  error?: string;
  createdAt: string;
};

export type DestinationTestResult = { ok: boolean; latencyMs?: number; error?: string };

export type AuthStatus = { needsSetup: boolean; authenticated: boolean; email?: string; role?: string };

export type UserCard = { id: string; email: string; role: string; createdAt: string };

export type AnalyticsData = {
  forms: Array<{
    id: string;
    name: string;
    archived: boolean;
    starts: number;
    submissions: number;
    allTimeSubmissions: number;
    completionRate: number | null;
  }>;
  daily: Array<{ day: string; formId: string; kind: string; n: number }>;
};

export type PluginCard = {
  name: string;
  version: string;
  description: string;
  homepage?: string;
  enabled: boolean;
  loaded: boolean;
  error?: string;
  settingsSchema: Array<{ key: string; label: string; type?: string; placeholder?: string; hint?: string }>;
  settings: Record<string, string>;
  hasSecrets: boolean;
};

export type FieldTypeInfo = {
  id: string;
  label: string;
  group: string;
  hasOptions?: boolean;
};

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
  createForm: (data: Partial<VoiceForm> & { template?: string; from?: string }) =>
    request<VoiceForm>('/forms', { method: 'POST', body: JSON.stringify(data) }),
  listTemplates: () => request<FormTemplate[]>('/templates'),
  listFieldTypes: () => request<FieldTypeInfo[]>('/fields/types'),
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
  uploadImage: (filename: string, dataBase64: string) =>
    request<{ url: string }>('/uploads', {
      method: 'POST',
      body: JSON.stringify({ filename, data: dataBase64 }),
    }),
  authStatus: () => request<AuthStatus>('/auth/status'),
  authSetup: (email: string, password: string) =>
    request<{ ok: boolean }>('/auth/setup', { method: 'POST', body: JSON.stringify({ email, password }) }),
  authLogin: (email: string, password: string) =>
    request<{ ok: boolean }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  authLogout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  getAnalytics: () => request<AnalyticsData>('/analytics'),
  listUsers: () => request<UserCard[]>('/users'),
  createUser: (email: string, password: string, role: string) =>
    request<UserCard>('/users', { method: 'POST', body: JSON.stringify({ email, password, role }) }),
  updateUser: (id: string, patch: { role?: string; password?: string }) =>
    request<UserCard>(`/users/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(patch) }),
  deleteUser: (id: string) => request<void>(`/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listPlugins: () => request<PluginCard[]>('/plugins'),
  updatePlugin: (name: string, enabled: boolean, settings: Record<string, string>) =>
    request<PluginCard>(`/plugins/${encodeURIComponent(name)}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled, settings }),
    }),
  installPlugin: (url: string) =>
    request<PluginCard>('/plugins/install', { method: 'POST', body: JSON.stringify({ url }) }),
  getDestinations: (formId: string) =>
    request<DestinationCard[]>(`/forms/${encodeURIComponent(formId)}/destinations`),
  saveDestination: (formId: string, provider: string, enabled: boolean, config: Record<string, string>) =>
    request<{ ok: boolean }>(`/forms/${encodeURIComponent(formId)}/destinations/${encodeURIComponent(provider)}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled, config }),
    }),
  testDestination: (formId: string, provider: string, config: Record<string, string>) =>
    request<DestinationTestResult>(
      `/forms/${encodeURIComponent(formId)}/destinations/${encodeURIComponent(provider)}/test`,
      { method: 'POST', body: JSON.stringify({ config }) },
    ),
  listDeliveries: (formId: string) =>
    request<DeliveryRecord[]>(`/forms/${encodeURIComponent(formId)}/deliveries`),
  listThemes: () => request<ThemesIndex>('/themes'),
  getTheme: (id: string) => request<Theme>(`/themes/${encodeURIComponent(id)}`),
  createTheme: (data: Partial<Theme> & { from?: string }) =>
    request<Theme>('/themes', { method: 'POST', body: JSON.stringify(data) }),
  updateTheme: (id: string, data: Partial<Theme>) =>
    request<Theme>(`/themes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  saveThemeDraft: (id: string, data: Partial<Theme>) =>
    request<Theme>(`/themes/${encodeURIComponent(id)}/draft`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  discardThemeDraft: (id: string) =>
    request<Theme>(`/themes/${encodeURIComponent(id)}/draft`, { method: 'DELETE' }),
  deleteTheme: (id: string) =>
    request<void>(`/themes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  setDefaultTheme: (id: string) =>
    request<{ ok: boolean }>(`/themes/${encodeURIComponent(id)}/default`, { method: 'PUT' }),
  importTheme: (data: unknown) =>
    request<Theme>('/themes/import', { method: 'POST', body: JSON.stringify(data) }),
  getSettings: () => request<Record<string, string | boolean>>('/settings'),
  saveSettings: (settings: Record<string, string>) =>
    request<{ ok: boolean }>('/settings', { method: 'PUT', body: JSON.stringify(settings) }),
};
