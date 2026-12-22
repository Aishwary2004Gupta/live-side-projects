import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { normalView, attribute, varying, dFdx, dFdy, abs, max, step, mix, smoothstep, float, vec4 } from 'three/tsl';
import { sharp } from './pixelart.js';
import { detail } from './textures.js';
import { outline } from './shared.js';

const maps = {};
const mats = {};
function material(key) {
  if (mats[key]) return mats[key];
  if (key === 'glow') return (mats[key] = new THREE.MeshBasicNodeMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const m = new THREE.MeshLambertNodeMaterial({ vertexColors: true });
  const map = key === 'tile' ? 'flat' : key;
  const tex = sharp(maps[map] ||= detail[map]());
  m.colorNode = tex;
  if (key === 'tile') {
    m.mrtNode = outline(normalView, 0.55); // too fine for edge highlights
    // a joint along one side, always one art pixel wide; it fades when the tiles get too small to be told apart
    const e = varying(attribute('edge', 'vec2')), px = max(abs(dFdx(e.x)), abs(dFdy(e.x))).max(1e-5);
    const joint = step(e.x, px).mul(smoothstep(0.24, 0.12, px.div(e.y)));
    m.colorNode = vec4(tex.rgb.mul(mix(float(1), float(0.5), joint)), 1);
  }
  if (key === 'bark') m.mrtNode = outline(normalView, 0.6);
  return (mats[key] = m);
}

const _c = new THREE.Color();
const V = (a) => (a.isVector3 ? a : new THREE.Vector3(...a));

// Collects coloured primitives and merges them into one mesh per texture.
export class Builder {
  constructor() { this.parts = {}; this.m = new THREE.Matrix4(); }

  add(geo, mat, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], k = 1, uv = true, turn = false, q = null } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
    const quat = q || new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
    if (uv) this.boxUV(g, s, turn, p);
    if (mat === 'tile') {
      const at = g.attributes.position, w = geo.parameters.width, edge = new Float32Array(at.count * 2);
      for (let i = 0; i < at.count; i++) { edge[i * 2] = at.getX(i) + w / 2; edge[i * 2 + 1] = w; }
      g.setAttribute('edge', new THREE.BufferAttribute(edge, 2));
    }
    g.applyMatrix4(new THREE.Matrix4().compose(V(p), quat, V(s)));
    g.applyMatrix4(this.m);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    _c.set(color); if (k !== 1) _c.multiplyScalar(k);
    for (let i = 0; i < n; i++) _c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (this.parts[mat] ||= []).push(g);
    return this;
  }
  boxUV(g, s, turn, o) {
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    const ox = (o[0] ?? o.x) * 0.37 + (o[2] ?? o.z) * 0.61;
    for (let i = 0; i < p.count; i += 3) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      for (let j = i; j < i + 3; j++) {
        const x = p.getX(j) * s[0], y = p.getY(j) * s[1], z = p.getZ(j) * s[2];
        let a, b;
        if (ay >= ax && ay >= az) { a = x; b = z; } else if (ax >= az) { a = z; b = y; } else { a = x; b = y; }
        if (turn) [a, b] = [b, a];
        uv[j * 2] = a / 2 + ox; uv[j * 2 + 1] = b / 2;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  box(mat, color, size, p, o = {}) { return this.add(new THREE.BoxGeometry(...size), mat, color, { p, ...o }); }
  cyl(mat, color, r0, r1, h, p, o = {}) { return this.add(new THREE.CylinderGeometry(r1, r0, h, o.seg || 8), mat, color, { p, ...o }); }
  ball(mat, color, r, p, o = {}) { return this.add(new THREE.IcosahedronGeometry(r, o.detail ?? 1), mat, color, { p, ...o }); }
  rock(mat, color, r, p, o = {}) { return this.add(new THREE.DodecahedronGeometry(r, 0), mat, color, { p, ...o }); }
  // tapered cylinder between two points
  limb(mat, color, a, b, r0, r1, o = {}) {
    a = V(a); b = V(b);
    const d = b.clone().sub(a), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return this.add(new THREE.CylinderGeometry(r1, r0, len * 1.04, o.seg || 7), mat, color, { ...o, p: a.clone().add(b).multiplyScalar(0.5), q });
  }
  build(name) {
    const group = new THREE.Group(); group.name = name || '';
    for (const [mat, list] of Object.entries(this.parts)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material(mat));
      mesh.castShadow = mat !== 'glow'; mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

export const glowColor = (hexs, k) => new THREE.Color(hexs).multiplyScalar(k);

export function lantern(b, [x, y, z], k = 1) {
  b.box('glow', glowColor('#ffb04a', 2.6), [0.13 * k, 0.17 * k, 0.13 * k], [x, y, z]);
  b.box('flat', '#46364a', [0.2 * k, 0.04 * k, 0.2 * k], [x, y - 0.1 * k, z]);
  b.add(new THREE.ConeGeometry(0.16 * k, 0.12 * k, 4), 'flat', '#46364a', { p: [x, y + 0.14 * k, z], r: [0, Math.PI / 4, 0] });
}

// A cluster of glowing prisms; each facet gets its own tone, the way a sprite is shaded.
export function crystals(b, at, dir, pal, n, size, r) {
  const d = new THREE.Vector3(...dir).normalize(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const v = d.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(i ? 1.0 : 0.1)).normalize();
    const len = size * (i ? 0.4 + r() * 0.5 : 1), rad = len * (0.15 + r() * 0.06);
    const q = new THREE.Quaternion().setFromUnitVectors(up, v);
    const base = new THREE.Vector3(...at).add(new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.3, r() - 0.5).multiplyScalar(i ? size * 0.7 : 0));
    const put = (geo, off) => {
      const pos = geo.toNonIndexed().attributes.position, by = pal.map(() => []);
      for (let t = 0; t < pos.count; t += 3) {
        const cx = pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2), cz = pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2);
        const a = Math.floor(((Math.atan2(cz, cx) + Math.PI) / (Math.PI * 2)) * 6);
        const list = by[[0, 1, 2, 1, 0, 1][a % 6]];
        for (let j = 0; j < 3; j++) list.push(pos.getX(t + j), pos.getY(t + j), pos.getZ(t + j));
      }
      by.forEach((list, k) => {
        if (!list.length) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
        g.computeVertexNormals();
        b.add(g, 'glow', glowColor(pal[k], [0.75, 1.0, 1.35][k]), { p: base.clone().addScaledVector(v, off), q });
      });
    };
    put(new THREE.CylinderGeometry(rad, rad * 0.8, len * 0.7, 6), len * 0.35);
    put(new THREE.ConeGeometry(rad, len * 0.32, 6), len * 0.86);
  }
}
