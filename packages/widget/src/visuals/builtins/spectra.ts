import { builtinVisualMeta, type VoiceVisual } from '@voiceform/core';
import { hexToRgb, rgba } from '../util.js';

interface Bar {
  ph: number;
  fr: number;
}

/** A radial spectrum analyser — bars radiate from a core that pulses with the
 *  voice. Bars use the theme text color; the core uses the accent. */
export const spectra: VoiceVisual = {
  ...builtinVisualMeta('spectra'),
  create() {
    let ctx!: CanvasRenderingContext2D;
    const bars: Bar[] = Array.from({ length: 56 }, () => ({
      ph: Math.random() * 6.283,
      fr: 0.7 + Math.random() * 2.1,
    }));
    return {
      init(c) {
        ctx = c;
      },
      resize() {},
      destroy() {},
      render({ t, level: lv, width: W, height: H, theme }) {
        const cx = W / 2;
        const cy = H / 2;
        const R = Math.min(W, H);
        const r0 = R * 0.21;
        const n = bars.length;
        const rot = t * 0.12;
        const text = hexToRgb(theme.text);
        const accent = hexToRgb(theme.accent);
        ctx.strokeStyle = rgba(text, 0.22);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r0 * 0.7, 0, 7);
        ctx.stroke();
        ctx.fillStyle = rgba(accent, 0.45 + lv * 0.5);
        ctx.beginPath();
        ctx.arc(cx, cy, 3 + lv * 4, 0, 7);
        ctx.fill();
        for (let i = 0; i < n; i++) {
          const b = bars[i];
          const ang = (i / n) * Math.PI * 2 + rot;
          const spec = Math.abs(Math.sin(t * b.fr + b.ph));
          const len = r0 * 0.14 + lv * (0.35 + 0.65 * spec) * R * 0.34;
          const x1 = cx + Math.cos(ang) * r0;
          const y1 = cy + Math.sin(ang) * r0;
          const x2 = cx + Math.cos(ang) * (r0 + len);
          const y2 = cy + Math.sin(ang) * (r0 + len);
          ctx.strokeStyle = rgba(text, 0.32 + lv * 0.6 * spec);
          ctx.lineWidth = Math.max(1.6, ((2 * Math.PI * r0) / n) * 0.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      },
    };
  },
};
