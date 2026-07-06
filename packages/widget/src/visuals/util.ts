import type { FormTheme } from '@voiceform/core';
import type { VVPTheme } from '@voiceform/core';

export type RGB = [number, number, number];

/** "#3984DB" | "#39d" → [57,132,219]. Falls back to mid-grey on garbage. */
export function hexToRgb(hex: string): RGB {
  const h = (hex || '').replace('#', '').trim();
  const s = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = Number.parseInt(s, 16);
  if (!Number.isFinite(n) || s.length < 6) return [136, 136, 136];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** Coerce a settings value to a finite number, else the default. */
export const num = (v: unknown, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : d;

/** Linear blend a→b by t (0..1). */
export function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/** Relative luminance 0..1 — used to decide light/dark for a background. */
export function luminance([r, g, b]: RGB): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Resolve the widget's theme tokens into the host-provided VVPTheme. */
export function toVisualTheme(tokens: FormTheme): VVPTheme {
  const bg = hexToRgb(tokens.backgroundColor);
  return {
    surface: tokens.surfaceColor,
    text: tokens.textColor,
    accent: tokens.primaryColor,
    isDark: luminance(bg) < 0.5,
  };
}
