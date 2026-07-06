import { builtinVisualMeta, type VoiceVisual } from '@voiceform/core';
import { num } from '../util.js';

/** Warm organic fluid that breathes and wobbles with speech rhythm. */
export const ember: VoiceVisual = {
  ...builtinVisualMeta('ember'),
  create() {
    let ctx!: CanvasRenderingContext2D;
    let warmth = 1;
    return {
      init(c, { settings }) {
        ctx = c;
        warmth = num(settings.warmth, 1);
      },
      resize() {},
      onSettingsChange(s) {
        warmth = num(s.warmth, warmth);
      },
      destroy() {},
      render({ t, level: lv, width: W, height: H }) {
        const cx = W / 2;
        const cy = H / 2;
        const R = Math.min(W, H);
        const base = R * 0.185;
        const amp = base * (0.06 + lv * 0.62);
        const g = ctx.createRadialGradient(cx, cy, base * 0.2, cx, cy, base * 2.7);
        g.addColorStop(0, `rgba(255,176,120,${(0.2 + lv * 0.5) * warmth})`);
        g.addColorStop(0.45, `rgba(214,79,92,${(0.13 + lv * 0.28) * warmth})`);
        g.addColorStop(1, 'rgba(214,79,92,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, base * 2.7, 0, 7);
        ctx.fill();
        ctx.beginPath();
        const N = 150;
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * Math.PI * 2;
          const d =
            Math.sin(a * 3 + t * 1.6) * 0.5 +
            Math.sin(a * 5 - t * 1.1) * 0.28 +
            Math.sin(a * 2 + t * 0.7) * 0.4 +
            Math.sin(a * 7 + t * 2.3) * 0.14;
          const r = base + amp * d;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath();
        const gg = ctx.createRadialGradient(cx - base * 0.35, cy - base * 0.4, base * 0.1, cx, cy, base * 1.65);
        gg.addColorStop(0, '#ffe3bd');
        gg.addColorStop(0.5, '#f08a56');
        gg.addColorStop(1, '#d24f5f');
        ctx.fillStyle = gg;
        ctx.fill();
        ctx.globalCompositeOperation = 'screen';
        const sh = ctx.createRadialGradient(cx - base * 0.3, cy - base * 0.35, 0, cx - base * 0.3, cy - base * 0.35, base * 0.95);
        sh.addColorStop(0, `rgba(255,242,222,${0.45 + lv * 0.4})`);
        sh.addColorStop(1, 'rgba(255,242,222,0)');
        ctx.fillStyle = sh;
        ctx.beginPath();
        ctx.arc(cx - base * 0.3, cy - base * 0.35, base * 0.95, 0, 7);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      },
    };
  },
};
