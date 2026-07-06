import { builtinVisualMeta, type VoiceVisual } from '@voiceform/core';

/** Spectral bands of light that undulate like the northern lights. Intrinsically
 *  colorful; designed for a dark surface. */
export const aurora: VoiceVisual = {
  ...builtinVisualMeta('aurora'),
  create() {
    let ctx!: CanvasRenderingContext2D;
    const bands = [
      { y: 0.36, f: 1.2, sp: 0.7, ph: 0.0, hue: 190, th: 0.2 },
      { y: 0.5, f: 0.9, sp: -0.5, ph: 1.5, hue: 300, th: 0.24 },
      { y: 0.62, f: 1.5, sp: 0.9, ph: 3.0, hue: 150, th: 0.18 },
      { y: 0.46, f: 0.6, sp: 0.4, ph: 4.2, hue: 265, th: 0.16 },
    ];
    return {
      init(c) {
        ctx = c;
      },
      resize() {},
      destroy() {},
      render({ t, level: lv, width: W, height: H }) {
        ctx.globalCompositeOperation = 'lighter';
        bands.forEach((b) => {
          const A = H * (0.03 + lv * 0.13);
          const th = H * b.th * (0.55 + lv * 0.6);
          const top: Array<[number, number]> = [];
          const bot: Array<[number, number]> = [];
          for (let x = 0; x <= W; x += 6) {
            const nx = x / W;
            const yy =
              H * b.y +
              Math.sin(nx * 6.283 * b.f + t * b.sp + b.ph) * A +
              Math.sin(nx * 6.283 * 2.3 - t * 0.6) * A * 0.4;
            top.push([x, yy]);
            bot.push([x, yy + th]);
          }
          ctx.beginPath();
          top.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
          for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
          ctx.closePath();
          const g = ctx.createLinearGradient(0, H * b.y - th, 0, H * b.y + th * 1.5);
          g.addColorStop(0, `hsla(${b.hue},92%,62%,0)`);
          g.addColorStop(0.5, `hsla(${b.hue},92%,63%,${0.24 + lv * 0.42})`);
          g.addColorStop(1, `hsla(${b.hue},92%,62%,0)`);
          ctx.fillStyle = g;
          ctx.fill();
        });
        ctx.globalCompositeOperation = 'source-over';
      },
    };
  },
};
