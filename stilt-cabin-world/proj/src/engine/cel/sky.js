// The painted backdrop of a drawn world: sky, moon, clouds and layers of land in the mist. Painted once on a canvas that spans half a turn
// and repeats; the meadow fades into it. It lies infinitely far away, so it slides past when the viewer turns.
import * as THREE from 'three/webgpu';
import { mix, screenUV, smoothstep, texture, vec2 } from 'three/tsl';
import { rng } from '../util.js';

const W = 8192, H = 1024, PX = W / Math.PI, LOW = -0.04, TALL = H / PX; // PX: pixels to a radian. LOW: where the picture begins, 0 is the edge of the meadow

// sky: { top, mid, low, mist, moon: { at, up, r, color, dark }, stars, clouds: [n, color, rim], layers: [{ up, amp, color, kind: 'hills' | 'peaks' | 'firs', seed, castle }] }
export function paintSky(sky) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), Y = (v) => H - (v - LOW) * PX, r = rng(sky.seed || 5);
  const wide = (draw, at, reach) => { for (const o of [-W, 0, W]) if (at + o + reach > 0 && at + o - reach < W) { x.save(); x.translate(at + o, 0); draw(); x.restore(); } }; // whatever crosses the seam appears on both sides
  { const g = x.createLinearGradient(0, 0, 0, H); for (const [v, k] of [[TALL + LOW, sky.top], [0.17, sky.mid], [0.05, sky.low], [0, sky.low]]) g.addColorStop(Math.min(1, Math.max(0, Y(v) / H)), k); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  for (let i = 0; i < (sky.stars || 0); i++) { const v = 0.075 + r() ** 0.7 * 0.27, k = 0.8 + r() ** 5 * 3; x.globalAlpha = Math.min(1, (v - 0.06) * 9) * (0.4 + r() * 0.6); x.fillStyle = '#fff6e0'; x.beginPath(); const a = r() * W, b = Y(v); if (k > 2) { x.moveTo(a, b - k * 3); for (const [p, q] of [[0.5, -0.5], [3, 0], [0.5, 0.5], [0, 3], [-0.5, 0.5], [-3, 0], [-0.5, -0.5]]) x.lineTo(a + p * k, b + q * k); } else x.arc(a, b, k, 0, 7); x.fill(); }
  x.globalAlpha = 1;
  if (sky.moon) wide(() => {
    const m = sky.moon, R = m.r * PX, b = Y(m.up);
    for (const [k, a] of [[2.6, 0.1], [1.9, 0.12], [1.4, 0.16]]) { x.globalAlpha = a; x.fillStyle = m.color; x.beginPath(); x.arc(0, b, R * k, 0, 7); x.fill(); }
    x.globalAlpha = 1; x.fillStyle = m.color; x.beginPath(); x.arc(0, b, R, 0, 7); x.fill(); x.clip();
    x.fillStyle = m.dark; for (const [p, q, k] of [[-0.35, -0.3, 0.24], [0.28, 0.1, 0.32], [-0.2, 0.45, 0.17], [0.45, -0.5, 0.13], [-0.68, 0.15, 0.12]]) { x.beginPath(); x.arc(p * R, b + q * R, k * R, 0, 7); x.fill(); }
    x.globalAlpha = 0.5; x.beginPath(); x.arc(0, b, R, 0, 7); x.arc(-R * 0.16, b - R * 0.14, R * 1.02, 0, 7, true); x.fill('evenodd');
  }, sky.moon.at * PX, sky.moon.r * PX * 3);
  if (sky.clouds) for (let i = 0; i < sky.clouds[0]; i++) {
    const v = 0.06 + r() * 0.24, k = 0.5 + r() * 0.9, puffs = Array.from({ length: 7 }, (_, j) => [(j - 3) * 46 * k + (r() - 0.5) * 20, (0.35 + Math.cos((j - 3) * 0.45) * 0.65) * (26 + r() * 26) * k]);
    wide(() => { x.beginPath(); x.rect(-W, 0, W * 2, Y(v)); x.clip(); for (const [col, up] of [[sky.clouds[2], 5], [sky.clouds[1], 0]]) { x.globalAlpha = 0.75; x.fillStyle = col; x.beginPath(); for (const [p, q] of puffs) { x.moveTo(p + q * 1.5, Y(v) - up); x.ellipse(p, Y(v) - up, q * 1.5, q, 0, 0, 7); } x.fill(); } }, r() * W, 400);
  }
  x.globalAlpha = 1;
  for (const l of sky.layers || []) {
    const q = rng(l.seed), waves = (l.kind === 'peaks' ? [3, 5, 8, 13, 21, 34, 55] : [2, 3, 5, 9, 14]).map((k) => [k, q() * 7, 1 / k ** 0.8]), sum = waves.reduce((s, w) => s + w[2], 0);
    const at = (p) => { let s = 0; for (const [k, ph, a] of waves) { const w = Math.sin((p / W) * Math.PI * 2 * k + ph); s += a * (l.kind === 'peaks' ? 1 - 2 * Math.abs(w) : w); } return l.up + l.amp * (s / sum); };
    x.fillStyle = l.color; x.beginPath(); x.moveTo(0, H); for (let p = 0; p <= W; p += 4) x.lineTo(p, Y(at(p))); x.lineTo(W, H); x.fill();
    if (l.kind === 'firs') for (let p = 0; p < W; p += 9 + q() * 26) { const t = (0.35 + q() * 0.65) * l.tree * PX, w = t * 0.24, b = Y(at(p)) + 5; wide(() => { x.beginPath(); for (let k = 0; k < 3; k++) { const y0 = b - (t * k) / 3.6, y1 = y0 - t * 0.46, s = w * (1 - k * 0.24); x.moveTo(-s, y0); x.lineTo(0, y1); x.lineTo(s, y0); } x.fill(); }, p, 60); }
    if (l.castle) wide(() => { const b = Y(at(l.castle * PX)) + 10; for (const [p, w, t] of [[-34, 15, 44], [-14, 20, 78], [10, 14, 56], [30, 18, 36]]) { x.fillStyle = l.color; x.fillRect(p - w / 2, b - t, w, t); x.beginPath(); x.moveTo(p - w * 0.8, b - t); x.quadraticCurveTo(p, b - t - 12, p + w * 0.5, b - t - w * 1.9); x.quadraticCurveTo(p + w * 0.3, b - t - 14, p + w * 0.8, b - t); x.fill(); x.fillStyle = '#ffdf9a'; x.fillRect(p - 2, b - t + 9, 4, 7); if (t > 50) x.fillRect(p - 5, b - t + 26, 4, 6); } }, l.castle * PX, 80);
    const g = x.createLinearGradient(0, Y(l.up + l.amp + (l.tree || 0)), 0, Y(-0.012)); g.addColorStop(0, `${sky.mist}00`); g.addColorStop(1, `${sky.mist}${l.haze || 'b0'}`); x.fillStyle = g; x.fillRect(0, 0, W, H); // mist lies in every valley
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; return map;
}

// The colour of the backdrop behind this pixel. lens: half the view, as tangents; edge: where the meadow ends on the way through the picture; sides: how dark it gets to the left and right
export const skyNode = (map, yaw, lens, edge, sides = 1) => { const a = screenUV.sub(0.5).mul(vec2(2, -2)).mul(lens).sub(edge), c = texture(map, vec2(a.x.sub(yaw).div(Math.PI), a.y.sub(LOW).div(TALL).clamp(0.002, 0.998))).rgb; return sides < 1 ? c.mul(mix(1, sides, smoothstep(0.08, 0.36, a.x.abs()))) : c; };
