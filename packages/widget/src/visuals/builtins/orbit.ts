import { builtinVisualMeta, type VoiceVisual } from '@voiceform/core';

/** Nested orbital rings with comets that quicken and lengthen with the voice. */
export const orbit: VoiceVisual = {
  ...builtinVisualMeta('orbit'),
  create() {
    let ctx!: CanvasRenderingContext2D;
    const rings = [
      { r: 0.17, hue: 15, sp: 1.3 },
      { r: 0.29, hue: 190, sp: -0.95 },
      { r: 0.41, hue: 280, sp: 0.65 },
      { r: 0.5, hue: 135, sp: -0.45 },
    ];
    return {
      init(c) {
        ctx = c;
      },
      resize() {},
      destroy() {},
      render({ t, level: lv, width: W, height: H }) {
        const cx = W / 2;
        const cy = H / 2;
        const M = Math.min(W, H);
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, M * 0.17);
        cg.addColorStop(0, `hsla(280,90%,70%,${0.22 + lv * 0.5})`);
        cg.addColorStop(1, 'hsla(280,90%,70%,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, W, H);
        rings.forEach((rg, idx) => {
          const R = M * rg.r * (1 + lv * 0.1 * Math.sin(t * 3 + idx));
          ctx.strokeStyle = `hsla(${rg.hue},80%,62%,0.15)`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(cx, cy, R, 0, 7);
          ctx.stroke();
          const ang = t * rg.sp * (1 + lv * 1.1) + idx * 1.7;
          const trail = 0.4 + lv * 1.8;
          ctx.strokeStyle = `hsla(${rg.hue},92%,66%,0.55)`;
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(cx, cy, R, ang - trail, ang);
          ctx.stroke();
          const x = cx + Math.cos(ang) * R;
          const y = cy + Math.sin(ang) * R;
          const sz = 6 + lv * 11;
          const g = ctx.createRadialGradient(x, y, 0, x, y, sz);
          g.addColorStop(0, `hsla(${rg.hue},95%,74%,1)`);
          g.addColorStop(1, `hsla(${rg.hue},95%,60%,0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, sz, 0, 7);
          ctx.fill();
        });
      },
    };
  },
};
