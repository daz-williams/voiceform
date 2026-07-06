/**
 * Voice Visual Plugin standard (VVP) — the contract for the animated AI voice
 * visual (the "orb"). Modeled on the WordPress mental model: the host (the
 * widget) owns the canvas, render loop, DPR, signal and theming; a *visual*
 * owns only what to draw given a frame. This module is the shared, DOM-free
 * contract: types + a synthetic signal driver. The visual implementations
 * themselves live in the widget (they touch a real 2D context).
 *
 * See docs/VOICE_VISUALS.md for the authoring guide.
 */

/** What the assistant is doing right now. Drives qualitative motion. */
export type VVPState = 'idle' | 'listening' | 'thinking' | 'speaking';

/** Host-resolved colors, handed to the visual each frame so one visual works
 *  on both a light and a dark platform. */
export interface VVPTheme {
  /** Card / panel background the visual draws over. */
  surface: string;
  /** Primary text color. */
  text: string;
  /** Resolved accent (may differ from the manifest's suggestion). */
  accent: string;
  /** Convenience flag for contrast decisions. */
  isDark: boolean;
}

/**
 * The single most important interface: every visual receives the same frame
 * each tick, regardless of whether the signal came from a live mic, the AI
 * state machine, or the synthetic demo driver. Get this right and everything
 * composes.
 */
export interface VVPFrame {
  /** Seconds since init (monotonic). All animation time comes from here — a
   *  visual must never read the wall clock, so the host can pause/scrub. */
  t: number;
  /** Seconds since the previous frame, clamped by the host (≤ 0.1s). */
  dt: number;
  /** Canvas size in CSS pixels (the host has already applied DPR). */
  width: number;
  height: number;

  /** Discrete AI state. */
  state: VVPState;
  /** 0..1 host-smoothed overall intensity ("loudness" / activity). */
  level: number;
  /** 0..1 un-smoothed instantaneous intensity (bring your own smoothing). */
  raw: number;
  /** Optional normalized frequency bins (fixed length 32). Degrade to `level`
   *  when absent. */
  bands?: Float32Array;

  /** When true the viewer prefers reduced motion — render a calm still state
   *  rather than relying on the host to freeze the loop. */
  reducedMotion: boolean;

  /** Host-provided colors. */
  theme: VVPTheme;
}

export interface VVPInitOpts {
  width: number;
  height: number;
  /** Resolved values for `manifest.settings`. */
  settings: Record<string, unknown>;
}

/**
 * A visual instance. The context is bound once at `init` (never carried on the
 * frame — the frame is data, the ctx is stable). `render` must be pure w.r.t.
 * drawing: no `Date.now`, no `requestAnimationFrame`, no DOM outside `ctx`.
 */
export interface VVPPlugin {
  init(ctx: CanvasRenderingContext2D, opts: VVPInitOpts): void;
  /** New CSS-pixel dimensions; the host handles DPR. */
  resize(width: number, height: number): void;
  /** Called every animation tick. */
  render(frame: VVPFrame): void;
  /** Live settings update (e.g. a Customizer slider) — cheaper than re-init. */
  onSettingsChange?(settings: Record<string, unknown>): void;
  /** Release any timers/buffers. */
  destroy(): void;
}

/** Author-defined knobs; the host renders these to UI. */
export type VVPSettingSchema =
  | { key: string; type: 'range'; label: string; min: number; max: number; step: number; default: number }
  | { key: string; type: 'toggle'; label: string; default: boolean }
  | { key: string; type: 'select'; label: string; options: string[]; default: string }
  | { key: string; type: 'color'; label: string; default: string };

export interface VVPManifest {
  /** Globally-unique slug or reverse-DNS id, e.g. "ember" or "com.acme.ember". */
  id: string;
  /** Display name shown in the picker. */
  name: string;
  /** Visual's own semver. */
  version: string;
  /** VVP contract version this targets, e.g. "1.x". */
  apiVersion: string;
  author: string;
  description: string;
  /** 4:3 preview (URL or data-URI). */
  thumbnail?: string;
  /** Background it is designed for; the host only offers it on a match. */
  surface: 'light' | 'dark' | 'both';
  /** Suggested accent (hex). */
  accent: string;
  /** Which states it visibly distinguishes. */
  states: VVPState[];
  /** Who clears the canvas each tick. Default 'host'; 'self' enables trails. */
  clear?: 'host' | 'self';
  /** Rendering context. Only '2d' in v1. */
  renderer?: '2d';
  settings?: VVPSettingSchema[];
}

/** A factory returns a fresh instance so the same visual can mount on many
 *  canvases (widget + Customizer preview) independently. */
export type VVPFactory = () => VVPPlugin;

/** A registered visual: manifest + factory. CSS-only built-ins (pulse/ring/…)
 *  carry no factory — the widget renders those with CSS instead of a canvas. */
export interface VoiceVisual {
  manifest: VVPManifest;
  /** Absent for CSS built-ins (`kind: 'css'`). */
  create?: VVPFactory;
  /** How the widget renders it. */
  kind: 'canvas' | 'css';
}

/** Manifest + how the widget renders it. The DOM-free half of a built-in
 *  visual — shared by the widget (which attaches a factory) and the admin
 *  Customizer (which renders the picker + settings from it). */
export interface BuiltinVisualMeta {
  manifest: VVPManifest;
  kind: 'canvas' | 'css';
}

const STATES: VVPState[] = ['idle', 'listening', 'thinking', 'speaking'];

function css(id: string, name: string, description: string): BuiltinVisualMeta {
  return {
    kind: 'css',
    manifest: { id, name, version: '1.0.0', apiVersion: '1.x', author: 'Voiceform', description, surface: 'both', accent: '#3984db', states: STATES },
  };
}

function canvas(m: Omit<VVPManifest, 'version' | 'apiVersion' | 'author' | 'states'>): BuiltinVisualMeta {
  return {
    kind: 'canvas',
    manifest: { version: '1.0.0', apiVersion: '1.x', author: 'Voiceform', states: STATES, clear: 'host', ...m },
  };
}

/**
 * The built-in Voice Visuals: the four legacy CSS orbs, then the canvas gallery.
 * This is the single source of truth for their manifests; the widget maps each
 * id to a draw factory, the admin renders the picker from the same list.
 */
export const BUILTIN_VISUAL_META: BuiltinVisualMeta[] = [
  css('pulse', 'Pulse', 'Soft gradient orb that breathes with the voice.'),
  css('ring', 'Ring', 'A hollow ring with an orbiting halo.'),
  css('wave', 'Wave', 'Five bars that dance while speaking.'),
  css('minimal', 'Minimal', 'A quiet flat disc with a mic glyph.'),
  canvas({
    id: 'ember',
    name: 'Ember',
    description: 'Warm organic fluid that breathes and wobbles with speech rhythm.',
    surface: 'dark',
    accent: '#e8794f',
    settings: [{ key: 'warmth', type: 'range', label: 'Warmth', min: 0, max: 1, step: 0.05, default: 1 }],
  }),
  canvas({
    id: 'halo',
    name: 'Halo',
    description: 'A rotating sphere of points that jitters and swells, tinted to your accent.',
    surface: 'both',
    accent: '#4fd0e8',
  }),
  canvas({
    id: 'ribbon',
    name: 'Ribbon',
    description: 'Woven sine ribbons that swell across the panel as the assistant speaks.',
    surface: 'both',
    accent: '#3a8f86',
  }),
  canvas({
    id: 'spectra',
    name: 'Spectra',
    description: 'A radial spectrum analyser — bars radiate from a pulsing core.',
    surface: 'both',
    accent: '#8fb6ff',
  }),
  canvas({
    id: 'aurora',
    name: 'Aurora',
    description: 'Spectral bands of light that undulate like the northern lights.',
    surface: 'dark',
    accent: '#7c6cff',
  }),
  canvas({
    id: 'mesh',
    name: 'Mesh',
    description: 'A rippling wireframe lattice whose peaks rise and fall with the voice.',
    surface: 'both',
    accent: '#d1477a',
  }),
  canvas({
    id: 'orbit',
    name: 'Orbit',
    description: 'Nested orbital rings with comets that quicken and lengthen as it speaks.',
    surface: 'dark',
    accent: '#ff7a59',
  }),
  canvas({
    id: 'bloom',
    name: 'Bloom',
    description: 'A rose curve that blooms and spins through the spectrum as it speaks.',
    surface: 'both',
    accent: '#7a53d1',
    settings: [{ key: 'petals', type: 'range', label: 'Petals', min: 3, max: 9, step: 1, default: 5 }],
  }),
];

/** Look up a built-in visual's metadata by id. */
export function builtinVisualMeta(id: string): BuiltinVisualMeta {
  const m = BUILTIN_VISUAL_META.find((v) => v.manifest.id === id);
  if (!m) throw new Error(`Unknown built-in visual "${id}"`);
  return m;
}

/** Default resolved values for a visual's settings schema. */
export function defaultVisualSettings(manifest: VVPManifest): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const s of manifest.settings ?? []) out[s.key] = s.default;
  return out;
}

/** The marketplace filter name — plugins register visuals through this, exactly
 *  like `themes.registry`. Applied by the widget host. */
export const VISUALS_REGISTRY = 'visuals.registry';

/** The VVP contract version this build implements. */
export const VVP_API_VERSION = '1.0';

/** Is a visual's declared `apiVersion` compatible with this host? Same major. */
export function isVisualApiCompatible(apiVersion: string): boolean {
  const major = Number.parseInt(String(apiVersion).split('.')[0], 10);
  return major === 1;
}

/**
 * Validate a visual manifest, returning a list of human-readable problems
 * (empty = valid). Used by the author SDK/validator and any future
 * install-from-URL path before a third-party visual is trusted.
 */
export function validateVisualManifest(m: Partial<VVPManifest> | null | undefined): string[] {
  const errs: string[] = [];
  if (!m || typeof m !== 'object') return ['manifest is missing or not an object'];
  for (const k of ['id', 'name', 'version', 'apiVersion', 'author', 'description', 'surface', 'accent'] as const) {
    if (!m[k]) errs.push(`missing "${k}"`);
  }
  if (m.surface && !['light', 'dark', 'both'].includes(m.surface)) {
    errs.push('"surface" must be light | dark | both');
  }
  if (m.renderer && m.renderer !== '2d') errs.push(`"renderer" ${m.renderer} unsupported (v1 is 2d only)`);
  if (m.clear && !['host', 'self'].includes(m.clear)) errs.push('"clear" must be host | self');
  if (m.apiVersion && !isVisualApiCompatible(m.apiVersion)) {
    errs.push(`incompatible apiVersion "${m.apiVersion}" (host supports 1.x)`);
  }
  if (m.states && (!Array.isArray(m.states) || m.states.some((s) => !STATES.includes(s)))) {
    errs.push('"states" contains an unknown state');
  }
  for (const s of m.settings ?? []) {
    if (!s.key) errs.push('a setting is missing "key"');
    if (!['range', 'toggle', 'select', 'color'].includes(s.type)) {
      errs.push(`setting "${s.key}" has invalid type "${(s as { type: string }).type}"`);
    }
  }
  return errs;
}

/**
 * Synthetic level driver — a realistic activity envelope keyed off state, so
 * visuals can be built and previewed without a microphone. Ported from the
 * reference gallery's `speech()`/`idle()` and extended with thinking/listening.
 * Pure: same inputs → same output, and time is an argument.
 */
export function syntheticLevel(t: number, state: VVPState, seed = 0): number {
  if (state === 'idle') {
    return 0.09 + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.8 + seed));
  }
  if (state === 'listening') {
    // A touch livelier than idle — the assistant is "leaning in".
    return 0.14 + 0.09 * (0.5 + 0.5 * Math.sin(t * 1.6 + seed));
  }
  if (state === 'thinking') {
    // Searching, muted pulse.
    return 0.28 + 0.12 * Math.sin(t * 2.2 + seed);
  }
  // speaking: gated, multi-frequency envelope.
  const gate = Math.max(0, Math.sin(t * 1.15 + seed * 1.3));
  const slow = 0.55 + 0.45 * Math.sin(t * 0.6 + seed);
  const mid = 0.5 + 0.5 * Math.sin(t * 5.5 + seed * 2.0);
  const fast = 0.5 + 0.5 * Math.sin(t * 10.5 + seed * 0.7);
  return Math.min(1, gate * (0.45 * mid + 0.35 * fast + 0.2) * slow * 1.5);
}
