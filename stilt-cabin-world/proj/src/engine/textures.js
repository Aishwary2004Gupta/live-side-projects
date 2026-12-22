import { rng, hash2, noise, clamp } from './util.js';
import { pixelTexture } from './pixelart.js';

export const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const mul = (a, k) => a.map((v) => v * k);

export function make(w, h, fn, { srgb = true, repeat = false, plain = false, ...o } = {}) {
  const img = { data: new Uint8Array(w * h * 4) };
  const set = (x, y, col, a = 255) => {
    x = Math.round(x); y = Math.round(y);
    if (repeat) { x = ((x % w) + w) % w; y = ((y % h) + h) % h; }
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = a;
  };
  const get = (x, y) => { const i = (y * w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
  fn(set, get, w, h);
  return pixelTexture(w, h, img.data, plain ? { srgb, repeat, up: 0, down: 0 } : { srgb, repeat, ...o });
}

// large painted surfaces and tiling materials grow up to eight times, with new grain at every step
export const SURFACE = { up: 3, down: 1, grain: 0.05 };
export const TILING = { repeat: true, up: 3, down: 2, grain: 0.03 };

// ---------------------------------------------------------------- tiling detail maps, tinted by vertex colour
export const g = (v) => [v * 255, v * 255, v * 255];
export const detail = {
  flat: () => make(32, 32, (set) => { for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) set(i, j, g(0.93 + hash2(i, j) * 0.07)); }, TILING),
  plaster: () => make(64, 64, (set) => {
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const n = noise(i / 6, j / 6), h = hash2(i, j);
      set(i, j, g(n > 0.72 ? 0.9 : h > 0.95 ? 0.86 : 1));
    }
  }, TILING),
  wood: () => make(32, 32, (set) => {
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
      const plank = Math.floor(j / 4);
      let v = 0.86 + hash2(plank, 5) * 0.14;
      if (j % 4 === 3) v *= 0.68;
      else if (noise(i / 7 + plank * 9, j * 1.7) > 0.66) v *= 0.86;
      if ((i + plank * 13) % 32 === 0) v *= 0.72;
      set(i, j, g(v));
    }
  }, TILING),
  bark: () => make(32, 32, (set) => {
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) set(i, j, g(noise(i / 1.6, j / 6) > 0.56 ? 0.74 : noise(i / 2, j / 5 + 40) > 0.62 ? 1 : 0.88));
  }, TILING),
  stone: () => make(32, 32, (set) => {
    const pts = []; const r = rng(4);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) pts.push([x * 8 + (y % 2) * 4 + r() * 3, y * 6.4 + r() * 2, 0.8 + r() * 0.2]);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
      let a = 1e9, b = 1e9, v = 1, yy = 0;
      for (const [px, py, pv] of pts) for (let ox = -32; ox <= 32; ox += 32) for (let oy = -32; oy <= 32; oy += 32) {
        const d = Math.hypot((i - px - ox) * 0.8, (j - py - oy) * 1.2);
        if (d < a) { b = a; a = d; v = pv; yy = j - py - oy; } else if (d < b) b = d;
      }
      set(i, j, g(b - a < 0.95 ? 0.56 : v * (yy < -1 ? 1.0 : 0.88)));
    }
  }, TILING),
};

// ---------------------------------------------------------------- leaf clusters (r = shade) and grass tufts
let leafMap, bladeMap;
export function leafTexture() {
  const N = 14;
  return leafMap ||= make(N * 4, N, (set) => {
    for (let k = 0; k < 4; k++) {
      const r = rng(k + 11);
      for (let l = 0; l < 13; l++) {
        const a = r() * 6.283, q = Math.sqrt(r()) * 4.4;
        const cx = 6.5 + Math.cos(a) * q, cy = 6.5 + Math.sin(a) * q, v = 0.32 + r() * 0.5;
        const len = 1 + Math.round(r()), dir = r() > 0.5 ? 1 : -1;
        for (let s = -len; s <= len; s++) for (let w = 0; w < (Math.abs(s) === len ? 1 : 2); w++) {
          const x = Math.round(cx + s * dir), y = Math.round(cy + s * 0.6 + w);
          if (x >= 0 && x < N && y >= 0 && y < N) set(k * N + x, y, g(clamp(v + (w === 0 ? 0.22 : -0.1))));
        }
      }
    }
  }, { srgb: false, up: 3, down: 1 });
}
export function grassTexture() {
  const N = 10;
  return bladeMap ||= make(N * 4, N, (set) => {
    for (let k = 0; k < 4; k++) {
      const r = rng(k + 41);
      for (let b = 0; b < 5; b++) {
        const x0 = 1.5 + b * 1.7 + r(), h = 4 + r() * 6, lean = (r() - 0.5) * 5;
        for (let y = 0; y < h; y++) { const x = Math.round(x0 + lean * (y / 10) ** 1.7); if (x >= 0 && x < N) set(k * N + x, N - 1 - y, g(y / 9)); }
      }
    }
  }, { srgb: false, up: 3, down: 1, shapeOnly: true });
}

// five-tone ramps, dark to light, one row per plant
export const rampTexture = (rows) => make(5, rows.length, (set) => rows.forEach((r, j) => r.forEach((c, i) => set(i, j, hex(c)))), { plain: true });

// ---------------------------------------------------------------- pixel sprites: 16 cells of 16 x 16, eight to a row
// `draw` gets cell(id, (p) => ...), where p(x, y, colour) sets one texel and y = 0 is the ground row.
export const spriteAtlas = (draw, redraw = null) => make(128, 32, (set) => {
  const seen = {}, c = (h) => (seen[h] ||= hex(h));
  draw((id, paint) => { const ox = (id % 8) * 16, oy = Math.floor(id / 8) * 16; paint((x, y, h) => { if (x >= 0 && x < 16 && y >= 0 && y < 16) set(ox + x, oy + 15 - y, c(h)); }); });
}, { up: 3, down: 2, redraw });
export const stem = (p, x, h, col = '#4a8a3e', root = '#2f6a3c') => { for (let y = 0; y < h; y++) p(x, y, y < 2 ? root : col); };
export const disc = (p, cx, cy, rad, dark, midc, light) => { for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + 0.6) p(cx + x, cy + y, y - x > rad * 0.6 ? light : x - y > rad * 0.6 ? dark : midc); };
