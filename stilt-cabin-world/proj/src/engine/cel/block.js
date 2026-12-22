// The block a drawn world is built on: soft layers of earth with a hollow in each side, turf over the rim, vines, and stone hanging from its underside.
// Faces: 0 looks along +z, 1 along +x, 2 along -z, 3 along -x. Same options as the pixel look's block().
import * as THREE from 'three/webgpu';
import { Builder } from './shapes.js';
import { S as USUAL, H, rng, lerp, noise, fbm, smooth, clamp } from '../util.js';

const PI = Math.PI, R = 0.5; // R: how round the corners are
export const faceTurn = (f) => new THREE.Matrix4().makeRotationY((f * PI) / 2);
// pulls a point of the square top onto the rounded corner
export function inside(x, z, S = USUAL) {
  const k = S - R, dx = Math.abs(x) - k, dz = Math.abs(z) - k; if (dx <= 0 || dz <= 0) return [x, z];
  const l = Math.hypot(dx, dz), m = Math.max(dx, dz) / l; return [Math.sign(x) * (k + dx * m), Math.sign(z) * (k + dz * m)];
}

// layers: colours from the top down.  lawn(x, z, y): colour of the ground.  turf: colours of what hangs over the rim, or nothing for a block without grass.  vine: [stem, leaf]
export function block({ look, height, caves, layers, lawn, turf, vine, tone, seed = 21, boulders = 14, roots = 5, vines = 5, wet = () => false, size: S = USUAL }) {
  const group = new THREE.Group(), r = rng(seed), b = new Builder(), cols = [], K = layers.map((c) => new THREE.Color(c)), mixed = new THREE.Color();
  const paint = (list) => { let i = 0; return () => list[i++]; };

  { // the top
    const n = 190, g = new THREE.PlaneGeometry(S * 2, S * 2, n, n).rotateX(-PI / 2), p = g.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) { const [x, z] = inside(p.getX(i), p.getZ(i), S), y = height(x, z); p.setXYZ(i, x, y, z); c.push(new THREE.Color(lawn(x, z, y))); }
    g.computeVertexNormals(); b.add(g, 'earth', '#fff', { paint: paint(c), ink: 0 });
  }

  const inCave = (f, s, y, m = 0.3) => caves.some((c) => c.f === f && Math.abs(s - c.s) < c.w + m && y > c.y - m && y < c.y + c.h + m);
  for (let f = 0; f < 4; f++) {
    const cave = caves.find((c) => c.f === f), turned = faceTurn(f), cx = cave.s, cy = cave.y + cave.h * (cave.round ? 0.5 : 0.4);
    const at = (s) => (f === 0 ? [s, S] : f === 1 ? [S, -s] : f === 2 ? [-s, -S] : [-S, s]), top = (s) => height(...inside(...at(s), S));
    const hole = (s, y) => { const u = (s - cave.s) / cave.w; return cave.round ? u * u + ((y - cave.y - cave.h / 2) / (cave.h / 2)) ** 2 < 1 : Math.abs(u) < 1 && y > cave.y && y < cave.y + cave.h * (1 - u * u) ** 0.375; };
    // the wall: layers that bulge, like dough
    const nx = 170, ny = 56, pos = [], col = [], idx = [], gone = [], edges = [0, 0.17, 0.42, 0.7, 1.001];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      let s = -S + (i / nx) * S * 2, y = lerp(top(s), -H, j / ny); const out = hole(s, y); gone.push(out);
      if (out) { let a = 0, c = 1; for (let k = 0; k < 14; k++) { const m = (a + c) / 2; if (hole(lerp(cx, cx + (s - cx) * 40, m), lerp(cy, cy + (y - cy) * 40, m))) a = m; else c = m; } s = cx + (s - cx) * 40 * c; y = cy + (y - cy) * 40 * c; }
      const t = top(s), d = clamp((t - y) / (t + H) + (noise(s * 0.8 + f * 9 + 30, f + 5) - 0.5) * 0.09 * smooth(0, 0.15, (t - y) / (t + H)), 0, 1), k = edges.findIndex((e) => d < e) - 1, u = (d - edges[k]) / (edges[k + 1] - edges[k]);
      const bulge = (0.05 + k * 0.022) * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 4)) + (fbm(s * 1.1 + f * 13 + 50, y * 1.5 + 50) - 0.5) * 0.3 * smooth(0, 0.12, d) - 0.22 * smooth(0.9, 1, d) - k * 0.03;
      const over = Math.max(0, Math.abs(s) - (S - R)) / R, a = (over * PI) / 4, q = R + (out ? 0 : bulge), k1 = S - R;
      pos.push(over ? Math.sign(s) * (k1 + q * Math.sin(a)) : s, y, k1 + q * Math.cos(a));
      col.push(mixed.copy(K[k]).multiplyScalar(0.82 + noise(s * 2.3 + f * 5 + 9, y * 5 + 40) * 0.36).clone());
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, c = a + nx + 1; for (const t of [[a, c, a + 1], [a + 1, c, c + 1]]) if (!t.every((v) => gone[v])) idx.push(...t); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    b.m.copy(turned); b.add(g, 'earth', '#fff', { paint: paint(col), ink: 0.9 });

    // the hollow behind the opening
    const N = 40, rings = [[0, 1], [0.12, 1.03], [0.4, 1.02], [0.7, 0.88], [0.92, 0.55], [1, 0.02]], v = [], vi = [], rim = [];
    for (let i = 0; i < N; i++) {
      if (cave.round) { const a = (i / N) * PI * 2; rim.push([Math.cos(a) * cave.w, cave.h / 2 + (Math.sin(a) * cave.h) / 2]); }
      else if (i < 10) rim.push([lerp(-1, 1, i / 9) * cave.w, 0]); else { const a = ((i - 9) / (N - 9)) * PI; rim.push([Math.cos(a) * cave.w, Math.sin(a) ** 0.75 * cave.h]); }
    }
    for (const [dd, k] of rings) for (const [x, y] of rim) { const c = cave.round ? cave.h / 2 : 0, w = 1 + (noise(x * 2 + 20, y * 2 + dd * 9 + 20) - 0.5) * 0.14 * (dd > 0 ? 1 : 0); v.push(cave.s + x * k * w, cave.y + c + (y - c) * (cave.round ? k : lerp(1, k, 0.8)) * (y > 0.01 ? w : 1), S + 0.03 - dd * cave.d); }
    for (let q = 0; q < rings.length - 1; q++) for (let i = 0; i < N; i++) { const A = q * N + i, B = q * N + ((i + 1) % N); vi.push(A, B, B + N, A, B + N, A + N); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); cg.setIndex(vi); cg.computeVertexNormals(); b.add(cg, 'earth', cave.c, { ink: 0 });

    if (!cave.frame) for (let i = 0; i < N; i++) { // stones set around the rim
      const [x, y] = rim[i]; if ((y < 0.05 && !cave.round) || r() < 0.1) continue;
      b.rock('stone', tone.rim(f, i), 0.17 + r() * 0.13, [cave.s + x * 1.05, cave.y + y + 0.03, S + 0.06], { r: [r() * 3, r() * 3, r() * 3], s: [1.1, 0.9, 0.8] });
    }
    for (let i = 0; i < boulders; i++) { const s = lerp(-S + 0.5, S - 0.5, r()), y = -0.95 - r() * (H - 1.4), k = 0.1 + r() * r() * 0.26; if (!inCave(f, s, y, 0.45)) b.rock('stone', tone.boulder(y, i), k, [s, y, S + 0.02], { r: [r() * 3, r() * 3, r() * 3], s: [1.25, 0.85, 0.7] }); }
    for (let i = 0; i < roots; i++) {
      let s = lerp(-S + 0.6, S - 0.6, r()), y = top(s) - 0.2; const pts = [[s, y, S + 0.02]];
      for (let k = 0; k < 3; k++) { s += (r() - 0.5) * 0.6; y -= 0.28 + r() * 0.25; if (inCave(f, s, y, 0.05)) break; pts.push([s, y, S + (k % 2 ? 0.06 : 0.12)]); }
      if (pts.length > 2) b.tube('wood', tone.root, pts, 0.075 + r() * 0.035, 0.02);
    }
    if (turf) for (let s = -S + 0.12; s < S - 0.05; s += 0.17 + r() * 0.09) { // turf over the rim
      const [x, z] = at(s), over = Math.max(0, Math.abs(s) - (S - R)) / R, a = (over * PI) / 4, k1 = S - R, y = top(s), l = 0.1 + r() ** 2 * 0.62; if (wet(x, z)) continue;
      const p = (q, h) => [over ? Math.sign(s) * (k1 + q * Math.sin(a)) : s, h, k1 + q * Math.cos(a)]; b.limb('leaf', turf[Math.floor(r() * turf.length)], p(R - 0.02, y - 0.03), p(R + 0.09, y - 0.1 - l), 0.14, 0.085, { ink: 0.75 });
    }
    for (let i = 0; i < vines; i++) {
      const s = lerp(-S + 0.6, S - 0.6, r()), l = 0.8 + r() * 1.5, y = top(s), n = Math.floor(l / 0.17), pts = []; if (wet(...at(s))) continue;
      for (let k = 0; k <= n; k++) pts.push([s + Math.sin(k * 0.8 + i) * 0.08, y - k * 0.17, S + 0.2 + Math.sin(k * 1.3 + i) * 0.03]);
      b.tube('leaf', vine[0], pts, 0.03, 0.012); pts.forEach((p, k) => { if (k) b.ball('leaf', vine[1 + (k % (vine.length - 1))], 0.085 * (1.1 - k / n / 2), [p[0] + (k % 2 ? 0.08 : -0.08), p[1], p[2] + 0.02], { s: [1.2, 0.75, 0.4], r: [0, 0, k % 2 ? -0.6 : 0.6] }); });
    }
    b.m.identity();
  }

  // the underside
  const u = rng(seed + 400), low = K.at(-1).clone().multiplyScalar(0.8);
  b.add(new THREE.PlaneGeometry(S * 2 - 0.5, S * 2 - 0.5).rotateX(PI / 2), 'earth', low, { p: [0, -H + 0.06, 0], ink: 0 });
  for (let i = 0; i < Math.round(130 * (S / USUAL) ** 1.5); i++) {
    const x = (u() * 2 - 1) * (S - 0.3), z = (u() * 2 - 1) * (S - 0.3), edge = S - Math.max(Math.abs(x), Math.abs(z)); if (edge > 1.9) continue;
    const l = 0.35 + u() * u() * 1.2 * (0.5 + 0.5 * Math.cos((Math.min(Math.abs(x), Math.abs(z)) / S) * 2)), w = 0.24 + u() * 0.3;
    b.add(new THREE.ConeGeometry(+Math.min(w, edge + 0.1).toFixed(2), +l.toFixed(1) || 0.3, 5), 'stone', tone.shard[Math.floor(u() * tone.shard.length)], { p: [x, -H - l / 2 + 0.14, z], r: [PI + (u() - 0.5) * 0.3, u() * 3, (u() - 0.5) * 0.3] });
  }
  return { group, b, r, finish: () => { group.add(b.build(look)); return group; } };
}
