import { builtinVisualMeta, type VoiceVisual } from '@voiceform/core';

/** A rose curve that blooms and spins through the spectrum as the assistant speaks. */
export const bloom: VoiceVisual = {
  ...builtinVisualMeta('bloom'),
  create() {
    let ctx!: CanvasRenderingContext2D;
    let k = 5;
    return {
      init(c, { settings }) {
        ctx = c;
        k = typeof settings.petals === 'number' ? settings.petals : 5;
      },
      resize() {},
      onSettingsChange(s) {
        if (typeof s.petals === 'number') k = s.petals;
      },
      destroy() {},
      render({ t, level: lv, width: W, height: H }) {
        const cx = W / 2;
        const cy = H / 2;
        const M = Math.min(W, H);
        const R = M * 0.34 * (0.6 + lv * 0.5);
        const rot = t * 0.28;
        const steps = 520;
        let prev: { x: number; y: number } | null = null;
        ctx.lineCap = 'round';
        for (let s = 0; s <= steps; s++) {
          const th = (s / steps) * Math.PI * 2;
          const rr = R * Math.cos(k * th) * (1 + 0.06 * Math.sin(t * 4 + th * 3) * lv);
          const x = cx + Math.cos(th + rot) * rr;
          const y = cy + Math.sin(th + rot) * rr;
          if (prev) {
            const hue = ((s / steps) * 360 + t * 30) % 360;
            ctx.strokeStyle = `hsla(${hue},72%,54%,0.9)`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
          prev = { x, y };
        }
        ctx.fillStyle = `rgba(40,36,44,${0.5 + lv * 0.5})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 2.5 + lv * 3, 0, 7);
        ctx.fill();
      },
    };
  },
};
