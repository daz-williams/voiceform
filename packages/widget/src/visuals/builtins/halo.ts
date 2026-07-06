import { builtinVisualMeta, type VoiceVisual } from '@voiceform/core';
import { hexToRgb, rgba } from '../util.js';

interface Pt {
  x: number;
  y: number;
  z: number;
  ph: number;
}

/** A slowly rotating sphere of points that jitters and swells with the voice.
 *  Tinted to the theme accent, so it sits on light or dark. */
export const halo: VoiceVisual = {
  ...builtinVisualMeta('halo'),
  create() {
    let ctx!: CanvasRenderingContext2D;
    const pts: Pt[] = Array.from({ length: 240 }, () => {
      const u = Math.random();
      const v = Math.random();
      const th = 2 * Math.PI * u;
      const ph = Math.acos(2 * v - 1);
      return {
        x: Math.sin(ph) * Math.cos(th),
        y: Math.cos(ph),
        z: Math.sin(ph) * Math.sin(th),
        ph: Math.random() * 6.283,
      };
    });
    return {
      init(c) {
        ctx = c;
      },
      resize() {},
      destroy() {},
      render({ t, level: lv, width: W, height: H, theme }) {
        const cx = W / 2;
        const cy = H / 2;
        const R = Math.min(W, H) * 0.37;
        const accent = hexToRgb(theme.accent);
        const ay = t * 0.32;
        const expand = 1 + lv * 0.55;
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.7);
        cg.addColorStop(0, rgba(accent, 0.1 + lv * 0.24));
        cg.addColorStop(1, rgba(accent, 0));
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, W, H);
        const cos = Math.cos(ay);
        const sin = Math.sin(ay);
        const projected = pts
          .map((pt) => {
            const X = pt.x * cos - pt.z * sin;
            const Z = pt.x * sin + pt.z * cos;
            const jitter = 1 + lv * 0.34 * Math.sin(t * 7 + pt.ph);
            const rr = R * expand * jitter;
            return { px: cx + X * rr, py: cy + pt.y * rr, depth: (Z + 1) / 2 };
          })
          .sort((a, b) => a.depth - b.depth);
        projected.forEach((o) => {
          const s = (0.5 + o.depth * 1.7) * (1 + lv * 1.5);
          const al = 0.16 + o.depth * 0.6;
          // Nearer points read brighter — lift the accent toward white by depth.
          const m = o.depth * 0.65;
          const r = Math.round(accent[0] + (255 - accent[0]) * m);
          const g = Math.round(accent[1] + (255 - accent[1]) * m);
          const b = Math.round(accent[2] + (255 - accent[2]) * m);
          ctx.beginPath();
          ctx.fillStyle = `rgba(${r},${g},${b},${al})`;
          ctx.arc(o.px, o.py, s, 0, 7);
          ctx.fill();
        });
      },
    };
  },
};
