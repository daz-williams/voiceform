import {
  syntheticLevel,
  type VoiceVisual,
  type VVPFrame,
  type VVPPlugin,
  type VVPState,
  type VVPTheme,
} from '@voiceform/core';
import { liveSignal } from './live-signal.js';

export interface RunnerOpts {
  visual: VoiceVisual; // must be kind: 'canvas'
  settings: Record<string, unknown>;
  theme: VVPTheme;
  state: VVPState;
  reducedMotion: boolean;
}

/** A representative frozen moment for the reduced-motion still. */
const REDUCED_T = 2.2;

/**
 * The Voice Visual host: owns one `<canvas>`, the DPR handling, the single
 * rAF loop, dt-clamping and signal smoothing. It builds a `VVPFrame` each tick
 * from the widget's status (via the synthetic driver) and hands it to the
 * visual's `render`. The visual only draws — it never touches time or the DOM.
 */
export class VisualRunner {
  private ctx: CanvasRenderingContext2D | null;
  private plugin: VVPPlugin | null;
  private clearMode: 'host' | 'self';
  private raf = 0;
  private t0 = 0;
  private last = 0;
  private level = 0;
  private cssW = 1;
  private cssH = 1;
  private dpr = 1;
  private state: VVPState;
  private theme: VVPTheme;
  private reduced: boolean;

  constructor(private canvas: HTMLCanvasElement, opts: RunnerOpts) {
    this.state = opts.state;
    this.theme = opts.theme;
    this.reduced = opts.reducedMotion;
    this.clearMode = opts.visual.manifest.clear ?? 'host';
    this.ctx = canvas.getContext('2d');
    this.plugin = opts.visual.create ? opts.visual.create() : null;
    this.measure();
    this.applyBackingSize();
    if (this.plugin && this.ctx) {
      this.plugin.init(this.ctx, { width: this.cssW, height: this.cssH, settings: opts.settings });
    }
    this.level = syntheticLevel(REDUCED_T, this.state);
    this.start();
  }

  private measure() {
    const r = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(1, Math.round(r.width));
    this.cssH = Math.max(1, Math.round(r.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
  }

  private applyBackingSize() {
    const pw = Math.round(this.cssW * this.dpr);
    const ph = Math.round(this.cssH * this.dpr);
    if (this.canvas.width !== pw) this.canvas.width = pw;
    if (this.canvas.height !== ph) this.canvas.height = ph;
  }

  resize() {
    const beforeW = this.cssW;
    const beforeH = this.cssH;
    this.measure();
    if (this.cssW === beforeW && this.cssH === beforeH) return;
    this.applyBackingSize();
    this.plugin?.resize(this.cssW, this.cssH);
    if (this.reduced) this.drawOnce();
  }

  setState(s: VVPState) {
    if (s === this.state) return;
    this.state = s;
    if (this.reduced) this.drawOnce();
  }

  setTheme(t: VVPTheme) {
    this.theme = t;
    if (this.reduced) this.drawOnce();
  }

  setSettings(s: Record<string, unknown>) {
    this.plugin?.onSettingsChange?.(s);
    if (this.reduced) this.drawOnce();
  }

  private draw(t: number, dt: number, live: number | null = null) {
    if (!this.ctx || !this.plugin) return;
    // Prefer a real audio level (mic / TTS) when the speech layer is feeding
    // one; otherwise fall back to the synthetic, state-driven envelope.
    const target = live != null ? live : syntheticLevel(t, this.state);
    const k = this.reduced ? 1 : Math.min(1, dt * 8);
    this.level += (target - this.level) * k;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.clearMode === 'host') ctx.clearRect(0, 0, this.cssW, this.cssH);
    const frame: VVPFrame = {
      t,
      dt,
      width: this.cssW,
      height: this.cssH,
      state: this.state,
      level: this.level,
      raw: target,
      reducedMotion: this.reduced,
      theme: this.theme,
    };
    try {
      this.plugin.render(frame);
    } catch (err) {
      // A misbehaving visual must never take down the widget — stop it.
      console.error('[voiceform] visual render failed:', err);
      this.destroy();
    }
  }

  private drawOnce() {
    this.draw(REDUCED_T, 0);
  }

  private tick = (now: number) => {
    if (!this.t0) {
      this.t0 = now;
      this.last = now;
    }
    let dt = (now - this.last) / 1000;
    if (dt > 0.1) dt = 0.1; // clamp so a backgrounded tab can't jump
    this.last = now;
    const t = (now - this.t0) / 1000;
    // Reduced motion stays on the calm still; only the live loop reacts to audio.
    this.draw(t, dt, this.reduced ? null : liveSignal.read(now));
    this.raf = requestAnimationFrame(this.tick);
  };

  private start() {
    if (this.reduced) {
      this.drawOnce();
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  }

  destroy() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    try {
      this.plugin?.destroy();
    } catch {
      /* ignore */
    }
    this.plugin = null;
  }
}
