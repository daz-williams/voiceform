# Voice Visuals

The **Voice Visual** is the animated graphic in the assistant panel — the "orb"
that reacts as the AI idles, listens, thinks and speaks. Voiceform ships a
gallery of them and treats each as a small, self-contained plugin conforming to
one contract (the **Voice Visual Plugin standard**, VVP), so anyone can author
their own to the same standard.

- **Users** pick a visual per theme in the Customizer → *AI panel → Voice
  visual*, tweak its options, and see it live in the preview.
- **Authors** write a factory that draws one frame at a time; the host owns the
  canvas, the render loop, DPR, theming and the signal.

The types and the synthetic signal driver live in `@voiceform/core`
(`packages/core/src/visuals.ts`); the host and the built-in visuals live in the
widget (`packages/widget/src/visuals/`).

---

## The mental model

The host gives every visual the **same frame** each animation tick, whatever the
real source is (a live mic, the synthesized TTS audio, or the synthetic demo
driver). The visual only decides **what to draw** given that frame. It never
touches a microphone, the wall clock, `requestAnimationFrame`, or the DOM.

```
host: owns <canvas>, DPR, rAF loop, dt-clamp, signal, theme, settings UI, lifecycle
visual: init(ctx) once → render(frame) every tick → destroy()
```

Because `render` is pure w.r.t. time (all time arrives as `frame.t`), the host
can pause, scrub, screenshot a single frame, or freeze it for reduced-motion.

## The contract

```ts
export interface VVPPlugin {
  init(ctx: CanvasRenderingContext2D, opts: VVPInitOpts): void;
  resize(width: number, height: number): void;      // CSS px; host handles DPR
  render(frame: VVPFrame): void;                     // every tick
  onSettingsChange?(settings: Record<string, unknown>): void; // live slider updates
  destroy(): void;
}

export interface VVPFrame {
  t: number;            // seconds since init (monotonic) — the ONLY time source
  dt: number;           // seconds since last frame, clamped ≤ 0.1
  width: number;        // canvas CSS width  (draw at logical size)
  height: number;       // canvas CSS height
  state: 'idle' | 'listening' | 'thinking' | 'speaking';
  level: number;        // 0..1 smoothed intensity  (real audio if available, else synthetic)
  raw: number;          // 0..1 un-smoothed intensity
  bands?: Float32Array; // optional 32-bin spectrum; fall back to `level`
  reducedMotion: boolean; // render a calm still when true
  theme: VVPTheme;      // { surface, text, accent, isDark } — read colors from here
}
```

### Rules

- **Time comes only from `frame.t`.** No `Date.now()`, no `performance.now()`.
- **Never start your own `requestAnimationFrame`.** The host drives the loop.
- **Read `frame.width/height` every render** — don't cache a size across a resize.
- **Draw in CSS pixels.** The host has already applied `setTransform(dpr, …)`.
- **Bind `ctx` once in `init`** and store it; the frame carries data, not the ctx.
- **Read colors from `frame.theme`** so one visual works on light and dark hosts.
  Intrinsically colorful visuals may keep their hues but should honor
  `theme.isDark` for contrast and use `theme.accent` for single-accent elements.
- **Respect `frame.reducedMotion`** — draw a legible static composition.
- The host clears the canvas before each tick by default. Declare
  `manifest.clear: 'self'` if you need to keep the previous frame (trails).

## Manifest

```ts
export const manifest: VVPManifest = {
  id: 'com.acme.ripple',   // globally unique slug or reverse-DNS
  name: 'Ripple',
  version: '1.0.0',        // your visual's semver
  apiVersion: '1.x',       // VVP contract version you target
  author: 'Acme',
  description: 'Concentric rings that pulse with the voice.',
  surface: 'both',         // 'light' | 'dark' | 'both' — where it's legible
  accent: '#3984db',       // suggested accent
  states: ['idle', 'listening', 'thinking', 'speaking'],
  clear: 'host',           // or 'self' for trails
  renderer: '2d',          // only '2d' in v1
  settings: [              // optional author-defined knobs (rendered by the host)
    { key: 'rings', type: 'range', label: 'Rings', min: 2, max: 8, step: 1, default: 4 },
  ],
};
```

Validate it with `validateVisualManifest(manifest)` — it returns a list of
problems (empty means valid) and is the same check a future install-from-URL
path uses.

## Settings schema

Four control types, rendered by the host into the Customizer:

```ts
| { key; type: 'range';  label; min; max; step; default: number }
| { key; type: 'toggle'; label; default: boolean }
| { key; type: 'select'; label; options: string[]; default: string }
| { key; type: 'color';  label; default: string }
```

Resolved values arrive via `init(ctx, { settings })` and, when the user drags a
slider, via `onSettingsChange(settings)` (nicer than a full re-init for live
preview).

## A complete "hello world"

```js
import { syntheticLevel } from '@voiceform/core'; // only if you want it standalone

export const manifest = {
  id: 'com.acme.ripple',
  name: 'Ripple',
  version: '1.0.0',
  apiVersion: '1.x',
  author: 'Acme',
  description: 'Concentric rings that pulse with the voice.',
  surface: 'both',
  accent: '#3984db',
  states: ['idle', 'speaking'],
  settings: [{ key: 'rings', type: 'range', label: 'Rings', min: 2, max: 8, step: 1, default: 4 }],
};

export default function createRipple() {
  let ctx, rings = 4;
  return {
    init(c, { settings }) { ctx = c; rings = settings.rings ?? 4; },
    resize() {},
    onSettingsChange(s) { rings = s.rings ?? rings; },
    destroy() {},
    render({ t, level, width: W, height: H, theme }) {
      const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.44;
      for (let i = 0; i < rings; i++) {
        const phase = (t * 0.6 + i / rings) % 1;
        const r = R * phase;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = theme.accent;
        ctx.globalAlpha = (1 - phase) * (0.25 + level * 0.6);
        ctx.lineWidth = 1.5 + level * 3;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  };
}
```

Study the eight built-ins in `packages/widget/src/visuals/builtins/` for richer
techniques (particle spheres, spectrum bars, rose curves, aurora bands).

## The signal, and building without a mic

`frame.level` is a real audio RMS when the widget has a tappable source — the
server-STT mic stream or the server-TTS audio element. Otherwise it's produced
by `syntheticLevel(t, state, seed)`, a realistic per-state envelope. Author and
test entirely against the synthetic driver; your visual can't tell the
difference. The host smooths `level`; use `raw` if you want your own smoothing.

## Registering (plugins)

The built-ins are compiled into the widget. A plugin adds its own visual through
the `visuals.registry` filter, exactly like `themes.registry`:

```js
hooks.addFilter('visuals.registry', (visuals) => [
  ...visuals,
  { manifest, kind: 'canvas', create: createRipple },
]);
```

## Status & scope

Shipping today (first-party): the contract in core, the widget host + the eight
built-in canvas visuals, the Customizer picker with per-visual settings and live
preview, and real-audio reactivity with synthetic fallback.

**Parked** (trigger: third-party visual authors appear): loading visuals by URL
into the **public** widget, and the untrusted-plugin sandbox (iframe / Worker +
`OffscreenCanvas` + `postMessage`, with a frame-budget watchdog). Until then,
third-party visuals should be reviewed and bundled, or loaded only into the
admin Customizer preview — never auto-injected into every visitor's page. See
ROADMAP.md → **M7 · Phase 4**.
