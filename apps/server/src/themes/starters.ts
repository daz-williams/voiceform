import {
  DEFAULT_AI_PANEL,
  DEFAULT_LAYOUT,
  DEFAULT_THEME,
  hooks,
  type Theme,
} from '@voiceform/core';

/**
 * Starter themes — the "twenty-*" default themes of Voiceform. They live in
 * code (not the database) and appear in the admin as a gallery; using one
 * copies it into the database where it becomes the user's own editable theme.
 * Plugins add starters via the `themes.registry` filter.
 */
type Starter = Omit<Theme, 'createdAt' | 'updatedAt'>;

const STARTERS: Starter[] = [
  {
    id: 'starter-midnight',
    name: 'Midnight',
    description: 'The signature look: deep navy, violet accent, soft glow.',
    tokens: { ...DEFAULT_THEME },
    layout: { ...DEFAULT_LAYOUT },
    aiPanel: { ...DEFAULT_AI_PANEL },
  },
  {
    id: 'starter-daylight',
    name: 'Daylight',
    description: 'Clean white surfaces with an indigo accent — at home on any corporate site.',
    tokens: {
      ...DEFAULT_THEME,
      primaryColor: '#4F46E5',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F4F5F9',
      textColor: '#1A1D27',
      mutedColor: '#6B7280',
      shadow: 'soft',
    },
    layout: { ...DEFAULT_LAYOUT },
    aiPanel: { ...DEFAULT_AI_PANEL },
  },
  {
    id: 'starter-glass',
    name: 'Glass',
    description: 'Frosted panels and a cyan orb over a near-black canvas.',
    tokens: {
      ...DEFAULT_THEME,
      primaryColor: '#22D3EE',
      backgroundColor: '#0A0E14',
      surfaceColor: '#131A24',
      textColor: '#EAF6FB',
      borderRadius: '20px',
      shadow: 'strong',
    },
    layout: { ...DEFAULT_LAYOUT },
    aiPanel: { ...DEFAULT_AI_PANEL, orbStyle: 'ring' },
    customCss:
      '.vf-form-panel, .vf-assistant { backdrop-filter: blur(12px); }\n.vf-field input, .vf-field textarea, .vf-field select { background: color-mix(in srgb, var(--vf-surface) 70%, transparent); }',
  },
  {
    id: 'starter-brutalist',
    name: 'Brutalist',
    description: 'Hard edges, mono type, zero radius. For portfolios with opinions.',
    tokens: {
      ...DEFAULT_THEME,
      primaryColor: '#FF3B30',
      backgroundColor: '#F5F2EA',
      surfaceColor: '#FFFFFF',
      textColor: '#111111',
      fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
      borderRadius: '0px',
      shadow: 'none',
      spacing: 'compact',
    },
    layout: { ...DEFAULT_LAYOUT },
    aiPanel: { ...DEFAULT_AI_PANEL, orbStyle: 'minimal', captions: true },
    customCss: '.vf-field input, .vf-field textarea, .vf-field select { border-width: 2px; border-color: #111; }',
  },
  {
    id: 'starter-boardroom',
    name: 'Boardroom',
    description: 'Muted slate and emerald — the safe pick for B2B lead forms.',
    tokens: {
      ...DEFAULT_THEME,
      primaryColor: '#059669',
      backgroundColor: '#F8FAFC',
      surfaceColor: '#FFFFFF',
      textColor: '#0F172A',
      mutedColor: '#64748B',
      fontFamily: "'Inter', system-ui, sans-serif",
      borderRadius: '10px',
      shadow: 'soft',
      spacing: 'cozy',
    },
    layout: { mode: 'form-dominant', mobile: 'stack' },
    aiPanel: { ...DEFAULT_AI_PANEL, orbSize: 130 },
  },
  {
    id: 'starter-playful',
    name: 'Playful',
    description: 'Warm cream, rounded corners, a coral orb that loves to bounce.',
    tokens: {
      ...DEFAULT_THEME,
      primaryColor: '#FF6B6B',
      backgroundColor: '#FFF8F0',
      surfaceColor: '#FFFFFF',
      textColor: '#3D2C29',
      borderRadius: '24px',
      shadow: 'soft',
      spacing: 'spacious',
    },
    layout: { ...DEFAULT_LAYOUT },
    aiPanel: { ...DEFAULT_AI_PANEL, orbStyle: 'wave', assistantName: 'Sunny' },
  },
];

export async function starterThemes(): Promise<Starter[]> {
  return hooks.applyFilters<Starter[]>('themes.registry', [...STARTERS]);
}
