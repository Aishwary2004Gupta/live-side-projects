import * as THREE from 'three/webgpu';
import { texture, uv } from 'three/tsl';
import { rng } from './util.js';

// One pixel size for the whole picture.
// Every texture is stored at several resolutions: smaller ones for zooming out, larger ones for zooming in. The GPU takes the
// one whose texels are about as big as an art pixel, so nothing breaks up into large blocks or dissolves into noise.
// Larger versions are grown with Scale2x (EPX), which keeps the drawn shapes and gives them clean one-pixel edges.
const opaque = (p) => p >>> 24 > 127;

function alike(a, b, tol, shapeOnly) {
  if (a === b) return true;
  if (opaque(a) !== opaque(b)) return false;
  if (!opaque(a) || shapeOnly) return true;
  return Math.abs((a & 255) - (b & 255)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs(((a >> 16) & 255) - ((b >> 16) & 255)) < tol;
}

function grow({ w, h, px }, { repeat, tol, shapeOnly, grain }, seed) {
  const W = w * 2, out = new Uint32Array(W * h * 2), r = rng(seed);
  for (let y = 0; y < h; y++) {
    const up = (y ? y - 1 : repeat ? h - 1 : 0) * w, dn = (y < h - 1 ? y + 1 : repeat ? 0 : y) * w, row = y * w;
    for (let x = 0; x < w; x++) {
      const p = px[row + x], a = px[up + x], d = px[dn + x], c = px[row + (x ? x - 1 : repeat ? w - 1 : 0)], b = px[row + (x < w - 1 ? x + 1 : repeat ? 0 : x)];
      let tl = p, tr = p, bl = p, br = p;
      if (!(a === p && b === p && c === p && d === p)) {
        const ca = alike(c, a, tol, shapeOnly), cd = alike(c, d, tol, shapeOnly), ab = alike(a, b, tol, shapeOnly), bd = alike(b, d, tol, shapeOnly);
        if (ca && !cd && !ab) tl = a;
        if (ab && !ca && !bd) tr = b;
        if (cd && !bd && !ca) bl = c;
        if (bd && !ab && !cd) br = d;
      }
      const o = y * 2 * W + x * 2;
      out[o] = tl; out[o + 1] = tr; out[o + W] = bl; out[o + W + 1] = br;
    }
  }
  if (grain) { // surfaces gain new detail as they grow: frayed edges and a few specks at the finer size
    const src = out.slice(), size = out.length, near = [1, -1, W, -W];
    for (let i = 0; i < size; i++) {
      const k = r();
      if (k < 0.2) { const j = i + near[(k * 20) | 0]; if (j >= 0 && j < size) out[i] = src[j]; }
      else if (k > 1 - grain) {
        const f = k > 1 - grain / 2 ? 1.1 : 0.88, p = src[i];
        out[i] = (p & 0xff000000) | (Math.min(255, ((p >> 16) & 255) * f) << 16) | (Math.min(255, ((p >> 8) & 255) * f) << 8) | Math.min(255, (p & 255) * f);
      }
    }
  }
  return { w: W, h: h * 2, px: out };
}

// Half size by vote, not by average: colours stay on the palette and edges stay hard.
function shrink({ w, h, px }) {
  const W = w >> 1, HH = h >> 1, out = new Uint32Array(W * HH);
  for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
    const i = y * 2 * w + x * 2, all = [px[i], px[i + 1], px[i + w], px[i + w + 1]], q = all.filter(opaque);
    if (q.length < 2) continue;
    let best = q[0], votes = -1;
    for (const p of q) { let n = 0; for (const o of q) if (alike(p, o, 40)) n++; if (n > votes) { votes = n; best = p; } }
    out[y * W + x] = best;
  }
  return { w: W, h: HH, px: out };
}

// data: RGBA bytes, top row first, as a canvas holds them
export function pixelTexture(w, h, data, { srgb = true, repeat = false, up = 2, down = 1, tol = 40, shapeOnly = false, grain = 0, redraw = null } = {}) {
  const src = new Uint32Array(data.buffer, data.byteOffset, w * h), px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) px.set(src.subarray(y * w, (y + 1) * w), (h - 1 - y) * w); // bottom row first, as the GPU reads it
  const levels = [{ w, h, px }];
  for (let i = 0; i < up; i++) {
    const l = grow(levels[0], { repeat, tol, shapeOnly, grain }, 7 + i);
    levels.unshift(l);
    // a chance to draw a detail properly at this size instead of growing it; y counts from the bottom
    redraw?.(2 << i, (x, y, c) => { l.px[y * l.w + x] = c ? (0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0 : 0; });
  }
  for (let i = 0; i < down; i++) levels.push(shrink(levels.at(-1)));
  const mips = levels.map((l) => ({ data: new Uint8Array(l.px.buffer), width: l.w, height: l.h }));
  const t = new THREE.DataTexture(mips[0].data, mips[0].width, mips[0].height);
  t.mipmaps = mips;
  t.generateMipmaps = false;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapNearestFilter;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// Reads slightly finer than the screen: texels are then never larger than an art pixel.
export const sharp = (t, at = uv(), k = -0.5) => texture(t, at).bias(k);
