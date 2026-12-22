// Models for the drawn look. The same calls as the pixel look's Builder, but everything comes out round, with an ink line whose weight follows the size of the part.
import * as THREE from 'three/webgpu';
import { noise } from '../util.js';

const V = (a) => (a.isVector3 ? a : new THREE.Vector3(...a)), UP = new THREE.Vector3(0, 1, 0), PI = Math.PI;
const cache = new Map(), once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

// ------------------------------------------------------------------ forms
function roundBox(w, h, d, r, fine, taper = 1) {
  const n = fine * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, m = g.attributes.normal, half = 0.5 / n, v = new THREE.Vector3(); r = Math.min(r, w / 2, h / 2, d / 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); v.set(x - Math.sign(x) * half, y - Math.sign(y) * half, z - Math.sign(z) * half).normalize();
    p.setXYZ(i, Math.sign(x) * (w / 2 - r) + v.x * r, Math.sign(y) * (h / 2 - r) + v.y * r, Math.sign(z) * (d / 2 - r) + v.z * r); m.setXYZ(i, v.x, v.y, v.z);
  }
  if (taper !== 1) for (let i = 0; i < p.count; i++) { const k = 1 + (taper - 1) * (p.getY(i) / h + 0.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  return g;
}
export function lathe(pts, { seg = 22, fold = 0, steps = 0 } = {}) {
  const P = pts.map((p) => new THREE.Vector2(...p)), g = new THREE.LatheGeometry(steps ? new THREE.SplineCurve(P).getPoints(steps) : P, fold ? 60 : seg);
  if (fold) { const a = g.attributes.position, top = pts.at(-1)[1]; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), w = Math.atan2(x, z), k = 1 + fold * (Math.sin(w * 8 + y * 1.5) + 0.4 * Math.sin(w * 13)) * Math.max(0, 1 - y / top); a.setXYZ(i, x * k, y, z * k); } g.computeVertexNormals(); }
  return g;
}
const cone = (r, h) => lathe([[0.001, -h / 2], [r * 0.8, -h / 2], [r, -h / 2 + r * 0.22], [r * 0.7, -h * 0.1], [r * 0.32, h * 0.28], [r * 0.12, h / 2 - r * 0.05], [0.001, h / 2]], { seg: r > 0.12 ? 16 : 9, steps: r > 0.12 ? 14 : 8 });
const drum = (r0, r1, h, seg) => { const b = Math.min(r0, r1, h / 2) * 0.35; return lathe([[0.001, -h / 2], [r0 - b, -h / 2], [r0 - b * 0.3, -h / 2 + b * 0.3], [r0, -h / 2 + b], [r1, h / 2 - b], [r1 - b * 0.3, h / 2 - b * 0.3], [r1 - b, h / 2], [0.001, h / 2]], { seg }); };
const capsule = (r0, r1, l, seg) => { const q = [0, 0.5, 0.87], a = [[0.001, -l / 2 - r0]]; for (const k of q.slice().reverse()) a.push([r0 * Math.sqrt(1 - k * k), -l / 2 - r0 * k]); for (const k of q) a.push([Math.max(0.001, r1 * Math.sqrt(1 - k * k)), l / 2 + r1 * k]); a.push([0.0005, l / 2 + r1]); return lathe(a, { seg }); };
const stone = (seed) => { const g = new THREE.SphereGeometry(1, 14, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + (noise(x * 1.7 + seed * 9 + 20, y * 1.7 + z * 1.3 + 20) - 0.5) * 0.7; p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };
function tube(pts, r0, r1, N, R) {
  const k = new THREE.CatmullRomCurve3(pts.map(V)), g = new THREE.TubeGeometry(k, N, 1, R), a = g.attributes.position, v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i <= N; i++) { k.getPointAt(i / N, q); const r = r0 + ((r1 - r0) * i) / N; for (let j = 0; j <= R; j++) { const n = i * (R + 1) + j; v.fromBufferAttribute(a, n).sub(q).multiplyScalar(r).add(q); a.setXYZ(n, v.x, v.y, v.z); } }
  return g;
}
// low, angular forms from the pixel look become round ones
function soften(g) {
  const p = g.parameters || {};
  if (g.type === 'ConeGeometry') return once(`cone${p.radius},${p.height}`, () => cone(p.radius, p.height));
  if (g.type === 'TorusGeometry') return new THREE.TorusGeometry(p.radius, p.tube, 9, p.radius > 0.3 ? 32 : 16, p.arc);
  return g;
}
// corners of a sharp form share one direction, so that the ink closes round them
function closed(p, n) {
  const sum = new Map(), key = (i) => `${Math.round(p[i * 3] * 2e3)},${Math.round(p[i * 3 + 1] * 2e3)},${Math.round(p[i * 3 + 2] * 2e3)}`, out = new Float32Array(n.length);
  for (let i = 0; i < n.length / 3; i++) { const k = key(i), s = sum.get(k) || [0, 0, 0]; s[0] += n[i * 3]; s[1] += n[i * 3 + 1]; s[2] += n[i * 3 + 2]; sum.set(k, s); }
  for (let i = 0; i < n.length / 3; i++) { const s = sum.get(key(i)), l = Math.hypot(...s) || 1; out.set([s[0] / l, s[1] / l, s[2] / l], i * 3); }
  return out;
}

const c0 = new THREE.Color(), M = new THREE.Matrix4(), NM = new THREE.Matrix3(), v0 = new THREE.Vector3(), lo = new THREE.Vector3(), hi = new THREE.Vector3();
let seeds = 0;

// ------------------------------------------------------------------ the builder
export class Builder {
  constructor() { this.m = new THREE.Matrix4(); this.parts = { body: [], flame: [] }; this.halos = []; }
  // mat: 'glow' shines by itself, 'flame' flickers, anything else is an ordinary surface.  shine: 0..1 between the two.  paint(x, y, z) gives a colour per point.  ink: weight of the line
  add(geo, mat, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], q = null, shine = mat === 'glow' ? 1 : 0, paint = null, ink = null, sharp = false } = {}) {
    const g = soften(geo), src = g.attributes.position, nor = g.attributes.normal, n = src.count, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), tone = new Uint8Array(n * 4);
    M.compose(V(p), q || new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(s)).premultiply(this.m); NM.getNormalMatrix(M); lo.setScalar(1e9); hi.setScalar(-1e9);
    c0.set(color); const put = (c, i) => { tone[i * 4] = Math.sqrt(Math.min(c.r, 1)) * 255; tone[i * 4 + 1] = Math.sqrt(Math.min(c.g, 1)) * 255; tone[i * 4 + 2] = Math.sqrt(Math.min(c.b, 1)) * 255; tone[i * 4 + 3] = shine * 255; };
    if (!g.boundingBox) g.computeBoundingBox();
    const size = g.boundingBox.getSize(v0), scale = Math.cbrt(Math.abs(M.determinant() / ((s[0] ?? s.x) * (s[1] ?? s.y) * (s[2] ?? s.z)))), thin = Math.min(size.x * (s[0] ?? s.x), size.y * (s[1] ?? s.y), size.z * (s[2] ?? s.z)) * scale;
    const y0 = g.boundingBox.min.y, tall = g.boundingBox.max.y - y0;
    for (let i = 0; i < n; i++) {
      if (paint) put(paint(src.getX(i), src.getY(i), src.getZ(i)), i); else put(c0, i);
      v0.fromBufferAttribute(src, i).applyMatrix4(M).toArray(pos, i * 3); v0.fromBufferAttribute(nor, i).applyMatrix3(NM).normalize().toArray(nrm, i * 3);
    }
    let hull;
    if (mat === 'flame') { hull = new Float32Array(n * 3); const seed = (seeds++ * 0.137) % 1; for (let i = 0; i < n; i++) hull.set([((src.getY(i) - y0) / tall) ** 1.5, seed, tall * scale * (s[1] ?? s.y)], i * 3); }
    else { const w = ink ?? (mat === 'glow' ? 0 : Math.min(1, Math.max(0.28, thin / 0.24))); hull = sharp || g.type === 'ExtrudeGeometry' ? closed(pos, nrm) : nrm.slice(); for (let i = 0; i < hull.length; i++) hull[i] *= w; }
    const idx = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i);
    this.parts[mat === 'flame' ? 'flame' : 'body'].push({ pos, nrm, tone, hull, idx, n, ink: mat !== 'flame' && hull.some((v) => v !== 0) }); return this;
  }
  box(mat, color, size, p, o = {}) { const low = Math.min(...size), r = low * (o.round ?? 0.32), fine = low > 0.1 ? 2 : 1; return this.add(once(`box${size},${r},${fine},${o.taper}`, () => roundBox(...size, r, fine, o.taper)), mat, color, { p, ...o }); }
  cyl(mat, color, r0, r1, h, p, o = {}) { return this.add(drum(r0, r1, h, Math.max(r0, r1) > 0.15 ? 24 : 12), mat, color, { p, ...o }); }
  ball(mat, color, r, p, o = {}) { const k = r > 0.4 ? [30, 22] : r > 0.1 ? [18, 13] : [11, 8]; return this.add(once(`ball${r}`, () => new THREE.SphereGeometry(r, ...k)), mat, color, { p, ...o }); }
  rock(mat, color, r, p, o = {}) { const k = (this.rocks = (this.rocks || 0) + 1) % 7, s = o.s || [1, 1, 1]; return this.add(once(`rock${k}`, () => stone(k)), mat, color, { p, ...o, s: s.map((v) => v * r * 1.12) }); }
  limb(mat, color, a, b, r0, r1 = r0, o = {}) { a = V(a); b = V(b); const d = b.clone().sub(a), l = d.length(); return this.add(capsule(r0, r1, l, Math.max(r0, r1) > 0.07 ? 14 : 8), mat, color, { ...o, p: a.clone().add(b).multiplyScalar(0.5), q: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()) }); }
  tube(mat, color, pts, r0, r1 = r0, o = {}) { const big = Math.max(r0, r1) > 0.06, ink = o.ink ?? Math.min(1, Math.max(0.3, (Math.max(r0, r1) * 2) / 0.24)); this.add(tube(pts, r0, r1, o.steps ?? (big ? 18 : 12), big ? 12 : 7), mat, color, { ...o, ink }); this.ball(mat, color, r0, pts[0], { ...o, ink }); return this.ball(mat, color, r1, pts.at(-1), { ...o, ink }); }
  lathe(mat, color, pts, o = {}) { return this.add(lathe(pts, { steps: 20, ...o }), mat, color, o); }
  dome(mat, color, r, p, o = {}) { return this.add(new THREE.SphereGeometry(r, 20, 9, 0, PI * 2, 0, PI / 2), mat, color, { p, ...o }); }
  // a gravestone with a round top, facing +z
  grave(mat, color, w, h, d, p, r) { const s = new THREE.Shape(), k = w / 2; s.moveTo(-k, 0); s.lineTo(k, 0); s.lineTo(k, h - k); s.absarc(0, h - k, k, 0, PI); s.lineTo(-k, 0); return this.add(new THREE.ExtrudeGeometry(s, { depth: d * 0.6, bevelEnabled: true, bevelSize: d * 0.2, bevelThickness: d * 0.2, bevelSegments: 3, curveSegments: 12 }), mat, color, { p, r }); }
  // a flame `h` high standing on p, with the light round it
  fire(color, h, p, halo = 1) { this.add(once('flame', () => lathe([[0.001, 0], [0.2, 0.1], [0.27, 0.3], [0.13, 0.68], [0.001, 1]], { seg: 12, steps: 12 })), 'flame', color, { p, s: [h, h, h] }); if (halo) this.halo(color, h * 2.6 * halo, [p[0], p[1] + h * 0.4, p[2]]); return this; }
  halo(color, size, p) { const at = V(p).clone().applyMatrix4(this.m); this.halos.push([at.x, at.y, at.z, size * Math.cbrt(this.m.determinant()), new THREE.Color(color)]); return this; }
  build(look, { shadow = true, ink = true } = {}) {
    const group = new THREE.Group();
    for (const [kind, list] of Object.entries(this.parts)) {
      if (!list.length) continue;
      const n = list.reduce((k, g) => k + g.n, 0), m = list.reduce((k, g) => k + g.idx.length, 0), pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), hull = new Float32Array(n * 3), tone = new Uint8Array(n * 4), idx = new Uint32Array(m);
      let a = 0, i = 0; for (const g of list) { pos.set(g.pos, a * 3); nrm.set(g.nrm, a * 3); hull.set(g.hull, a * 3); tone.set(g.tone, a * 4); for (let k = 0; k < g.idx.length; k++) idx[i++] = g.idx[k] + a; a += g.n; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('hull', new THREE.BufferAttribute(hull, 3)); geo.setAttribute('tone', new THREE.BufferAttribute(tone, 4, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const mesh = new THREE.Mesh(geo, kind === 'flame' ? look.flame : look.body); mesh.castShadow = shadow && kind === 'body'; group.add(mesh);
      if (kind === 'body' && ink && list.some((g) => g.ink)) { const drawn = new Uint32Array(list.reduce((k, g) => k + (g.ink ? g.idx.length : 0), 0)); let a = 0, i = 0; for (const g of list) { if (g.ink) for (let k = 0; k < g.idx.length; k++) drawn[i++] = g.idx[k] + a; a += g.n; } const line = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(geo.attributes)) line.setAttribute(k, v); line.setIndex(new THREE.BufferAttribute(drawn, 1)); group.add(new THREE.Mesh(line, look.outline)); }
    }
    if (this.halos.length) {
      const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex([0, 1, 2, 1, 3, 2]);
      geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(this.halos.flatMap((h) => h.slice(0, 4))), 4)); geo.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(this.halos.flatMap((h) => h[4].toArray())), 3)); geo.instanceCount = this.halos.length;
      const mesh = new THREE.Mesh(geo, look.halo); mesh.frustumCulled = false; mesh.renderOrder = 7; group.add(mesh);
    }
    return group;
  }
}

// A cluster of prisms with a point, every facet in its own tone.  pal: dark, middle, light
export function crystals(b, at, dir, pal, n, size, r, shine = 0.45) {
  const d = V(dir).clone().normalize(), tones = pal.map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    const v = d.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(i ? 1.1 : 0.1)).normalize(), l = size * (i ? 0.38 + r() * 0.5 : 1), w = l * (0.15 + r() * 0.05), q = new THREE.Quaternion().setFromUnitVectors(UP, v);
    const base = V(at).clone().add(new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.3, r() - 0.5).multiplyScalar(i ? size * 0.7 : 0)), ring = (k, y) => Array.from({ length: 6 }, (_, j) => [Math.cos((j / 6) * PI * 2) * k, y, Math.sin((j / 6) * PI * 2) * k]);
    const A = ring(w * 0.7, 0), B = ring(w, l * 0.68), top = [w * 0.15, l, 0], pos = [], tone = [];
    for (let j = 0; j < 6; j++) { const k = (j + 1) % 6, t = tones[[0, 1, 2, 1, 0, 1][j]], u = tones[[1, 2, 2, 1, 1, 2][j]]; pos.push(...A[j], ...B[j], ...A[k], ...A[k], ...B[j], ...B[k], ...B[j], ...top, ...B[k]); tone.push(t, t, t, t, t, t, u, u, u); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); let k = 0;
    b.add(g, 'crystal', '#fff', { p: base, q, shine, sharp: true, paint: () => tones[0] && tone[k++], ink: Math.min(1, w / 0.1) });
  }
}

// Runs `draw` with the builder moved to `m`, on top of wherever it already is.
export function within(b, m, draw) { const was = b.m.clone(); b.m.multiply(m); draw(); b.m.copy(was); }
export const at = (x, y, z, ry = 0, k = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(k, k, k));
