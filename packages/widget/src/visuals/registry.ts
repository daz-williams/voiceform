import { BUILTIN_VISUAL_META, type AiPanelSettings, type VoiceVisual } from '@voiceform/core';
import { ember } from './builtins/ember.js';
import { halo } from './builtins/halo.js';
import { ribbon } from './builtins/ribbon.js';
import { spectra } from './builtins/spectra.js';
import { aurora } from './builtins/aurora.js';
import { mesh } from './builtins/mesh.js';
import { orbit } from './builtins/orbit.js';
import { bloom } from './builtins/bloom.js';

/** Canvas visuals carry a draw factory; their manifest comes from core. */
const CANVAS_VISUALS: VoiceVisual[] = [ember, halo, ribbon, spectra, aurora, mesh, orbit, bloom];

/** The four legacy CSS orbs have no factory — the widget renders them with CSS
 *  (see VoicePanel). Their metadata also lives in the core catalog. */
const CSS_VISUALS: VoiceVisual[] = BUILTIN_VISUAL_META.filter((m) => m.kind === 'css').map((m) => ({
  manifest: m.manifest,
  kind: m.kind,
}));

/** All built-in visuals — CSS orbs first, then the canvas gallery. */
export const BUILTIN_VISUALS: VoiceVisual[] = [...CSS_VISUALS, ...CANVAS_VISUALS];

export function getVisual(id: string | undefined): VoiceVisual | undefined {
  if (!id) return undefined;
  return BUILTIN_VISUALS.find((v) => v.manifest.id === id);
}

/**
 * Which visual does this AI panel resolve to? Explicit `visualId` wins; else we
 * derive from the legacy `orb`/`orbStyle` so existing themes keep their look.
 */
export function resolveVisual(panel: AiPanelSettings): VoiceVisual {
  const id = panel.visualId ?? (panel.orb ? panel.orbStyle : 'minimal');
  return getVisual(id) ?? getVisual('pulse')!;
}
