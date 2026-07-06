import { builtinVisualMeta, type VoiceVisual } from '@voiceform/core';

/** A rippling wireframe lattice whose peaks rise and fall with the voice. */
export const mesh: VoiceVisual = {
  ...builtinVisualMeta('mesh'),
  create() {
    let ctx!: CanvasRenderingContext2D;
    const cols = 24;
    const rows = 13;
    return {
      init(c) {
        ctx = c;
      },
      resize() {},
      destroy() {},
      render({ t, level: lv, width: W, height: H }) {
        const gw = W * 0.9;
        const gh = H * 0.62;
        const ox = (W - gw) / 2;
        const oy = H * 0.46;
        const amp = 0.12 + lv * 0.95;
        const pt = (i: number, j: number) => {
          const nx = i / (cols - 1);
          const ny = j / (rows - 1);
          const z =
            Math.sin(nx * 6.0 + t * 1.6) * Math.cos(ny * 5.0 - t * 1.1) +
            0.5 * Math.sin((nx + ny) * 7 + t * 2.2);
          const zz = z * amp;
          return { px: ox + nx * gw, py: oy + ny * gh - zz * gh * 0.34 };
        };
        for (let j = 0; j < rows; j++) {
          ctx.beginPath();
          for (let i = 0; i < cols; i++) {
            const q = pt(i, j);
            i ? ctx.lineTo(q.px, q.py) : ctx.moveTo(q.px, q.py);
          }
          const hue = 195 + (j / (rows - 1)) * 150;
          ctx.strokeStyle = `hsla(${hue},72%,52%,${0.5 + lv * 0.4})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        for (let i = 0; i < cols; i++) {
          ctx.beginPath();
          for (let j = 0; j < rows; j++) {
            const q = pt(i, j);
            j ? ctx.lineTo(q.px, q.py) : ctx.moveTo(q.px, q.py);
          }
          const hue = 195 + (i / (cols - 1)) * 150;
          ctx.strokeStyle = `hsla(${hue},60%,55%,0.15)`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      },
    };
  },
};
