import { builtinVisualMeta, type VoiceVisual } from '@voiceform/core';
import { hexToRgb, mix, type RGB } from '../util.js';

/** Three woven sine ribbons — the primary in your text color, the second in
 *  your accent, the third a blend. Legible on any surface. */
export const ribbon: VoiceVisual = {
  ...builtinVisualMeta('ribbon'),
  create() {
    let ctx!: CanvasRenderingContext2D;
    const shape = [
      { lw: 2.2, ph: 0.0, base: 1.0, f: [[1, 0.9], [2.3, 0.5], [4.1, 0.25]] },
      { lw: 1.6, ph: 1.3, base: 0.72, f: [[1.4, 0.7], [3.1, 0.4], [5.5, 0.2]] },
      { lw: 1.6, ph: 2.6, base: 0.55, f: [[0.8, 0.6], [2.7, 0.35], [4.8, 0.18]] },
    ];
    return {
      init(c) {
        ctx = c;
      },
      resize() {},
      destroy() {},
      render({ t, level: lv, width: W, height: H, theme }) {
        const text = hexToRgb(theme.text);
        const accent = hexToRgb(theme.accent);
        const cols: RGB[] = [text, accent, mix(accent, text, 0.5)];
        shape.forEach((r, ri) => {
          const c = cols[ri];
          ctx.beginPath();
          ctx.lineWidth = r.lw;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.9)`;
          const A = (6 + lv * (H * 0.3)) * r.base;
          const norm = r.f.reduce((s, f) => s + f[1], 0);
          for (let x = 0; x <= W; x += 2) {
            const nx = x / W;
            const win = Math.sin(nx * Math.PI);
            let y = 0;
            r.f.forEach(([fr, wt]) => {
              y += Math.sin(nx * Math.PI * 2 * fr * 3 + t * (1.5 + fr) + r.ph) * wt;
            });
            y = H / 2 + (y / norm) * A * win;
            x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.stroke();
        });
      },
    };
  },
};
