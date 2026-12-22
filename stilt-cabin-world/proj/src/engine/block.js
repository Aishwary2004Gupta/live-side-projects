import * as THREE from 'three/webgpu';
import { normalView, texture, vec2, uv as texUV } from 'three/tsl';
import { Builder } from './builder.js';
import { outline } from './shared.js';
import { sharp } from './pixelart.js';
import { S, H, rng, lerp } from './util.js';

const PI = Math.PI;

// The block every world is built on: the ground, four faces of layered earth with a hollow in each, boulders, roots, turf over the rim,
// vines, and the broken stone hanging from its underside. Faces: 0 looks along +z, 1 along +x, 2 along -z, 3 along -x.
//   ground, side(f)   textures;  height(x, z)  the ground's relief
//   caves             one per face: { f, s: centre, y: floor, w: half width, h, d: depth, c: colour, mat, round, frame: no stones round the rim }
//   gap               { f, s }: where something falls over the edge and nothing else should be
//   wet(x, z)         where no turf hangs
//   tone              { rim(f), boulder(y), root, shard: [..] };  turf: sprite ids;  vine: ramp row
// Returns the group, the builder for more parts of the same block (call finish() when done) and the random source.
export function block({ ground, side, height, caves, leaves, sprites, tone, turf, vine, gap = null, wet = () => false, seed = 21, boulders = 26, roots = 7, vines = 6 }) {
  const group = new THREE.Group(), r = rng(seed), seg = 120;
  const geo = new THREE.PlaneGeometry(S * 2, S * 2, seg, seg).rotateX(-PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const gm = new THREE.MeshLambertNodeMaterial();
  gm.colorNode = sharp(ground);
  gm.mrtNode = outline(normalView, 0.12);
  const lawn = new THREE.Mesh(geo, gm);
  lawn.receiveShadow = lawn.castShadow = true;
  group.add(lawn);

  const b = new Builder();
  const inCave = (f, s, y, m = 0.3) => caves.some((c) => c.f === f && Math.abs(s - c.s) < c.w + m && y > c.y - m && y < c.y + c.h + m);
  const inGap = (f, s, m) => gap && f === gap.f && Math.abs(s - gap.s) < m;

  for (let f = 0; f < 4; f++) {
    const at = (s) => (f === 0 ? [s, S] : f === 1 ? [S, -s] : f === 2 ? [-s, -S] : [-S, s]);
    const out = [[0, 1], [1, 0], [0, -1], [-1, 0]][f], turned = faceTurn(f);
    const cave = caves.find((c) => c.f === f), lift = (s) => { const h = height(...at(s)); return Math.abs(h) < 0.2 ? 0 : h; };

    const shape = new THREE.Shape();
    shape.moveTo(-S, -H); shape.lineTo(S, -H);
    for (let i = seg; i >= 0; i--) { const s = -S + (i / seg) * S * 2; shape.lineTo(s, height(...at(s))); }
    const rim = [], N = 26;
    for (let i = 0; i < N; i++) {
      const j = 1 + (r() - 0.5) * 0.12;
      let x, y;
      if (cave.round) { const a = (i / N) * PI * 2; x = Math.cos(a) * cave.w * j; y = cave.h / 2 + (Math.sin(a) * cave.h / 2) * j; }
      else if (i < 7) { x = lerp(-1, 1, i / 6) * cave.w; y = 0; }
      else { const a = ((i - 6) / (N - 6)) * PI; x = Math.cos(a) * cave.w * j; y = Math.pow(Math.sin(a), 0.75) * cave.h * j; }
      rim.push([x, y]);
    }
    shape.holes.push(new THREE.Path(rim.slice().reverse().map(([x, y]) => new THREE.Vector2(x + cave.s, y + cave.y))));
    const g = new THREE.ShapeGeometry(shape), pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + S) / (S * 2), 1 + pos.getY(i) / H);
    g.translate(0, 0, S).applyMatrix4(turned);
    const face = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
    const tops = Array.from({ length: seg + 1 }, (_, i) => height(...at(-S + (i / seg) * S * 2)));
    if (Math.max(...tops.map(Math.abs)) < 0.2) face.colorNode = sharp(side(f));
    else { // a hilly rim: the layers of earth rise and sink with it
      const line = new THREE.DataTexture(Uint16Array.from(tops, (h) => THREE.DataUtils.toHalfFloat(h)), seg + 1, 1, THREE.RedFormat, THREE.HalfFloatType);
      line.minFilter = line.magFilter = THREE.LinearFilter; line.needsUpdate = true;
      const h = texture(line, vec2(texUV().x, 0.5)).r;
      face.colorNode = sharp(side(f), vec2(texUV().x, texUV().y.mul(H).div(h.add(H))));
    }
    const mesh = new THREE.Mesh(g, face);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);

    // hollow behind the opening
    const rings = [[0, 1], [0.12, 1.04], [0.4, 1.02], [0.7, 0.86], [0.92, 0.55], [1, 0]], v = [];
    const pt = (i, q) => {
      const [x, y] = rim[(i + N) % N], [dd, k] = rings[q], cy = cave.round ? cave.h / 2 : 0;
      return [cave.s + x * k, cave.y + cy + (y - cy) * (cave.round ? k : lerp(1, k, 0.8)), S - dd * cave.d];
    };
    for (let q = 0; q < rings.length - 1; q++) for (let i = 0; i < N; i++) {
      const A = pt(i, q), B = pt(i + 1, q), C = pt(i + 1, q + 1), D = pt(i, q + 1);
      v.push(...A, ...B, ...C, ...A, ...C, ...D);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    cg.computeVertexNormals();
    b.m.copy(turned);
    b.add(cg, cave.mat, cave.c);

    for (let i = 0; i < N; i++) { // stones set around the rim
      const [x, y] = rim[i];
      if ((y < 0.05 && !cave.round) || cave.frame || r() < 0.18) continue;
      const rr = 0.13 + r() * 0.15;
      b.rock('stone', tone.rim(f), rr, [cave.s + x * 1.04, cave.y + y + 0.03, S + 0.02], { r: [r() * 3, r() * 3, r() * 3], s: [1.15, 0.9, 0.75] });
    }
    for (let i = 0; i < boulders; i++) { // half buried in the face
      const s = lerp(-S + 0.3, S - 0.3, r()), y = -0.95 - r() * (H - 1.35);
      if (inCave(f, s, y, 0.45) || inGap(f, s, 1.5)) continue;
      const rr = 0.09 + r() * r() * 0.28;
      b.rock('stone', tone.boulder(y), rr, [s, y, S - rr * 0.25], { r: [r() * 3, r() * 3, r() * 3], s: [1.2, 0.85, 0.7] });
    }
    for (let i = 0; i < roots; i++) {
      let s = lerp(-S + 0.4, S - 0.4, r()), y = lift(s) - 0.25;
      if (inGap(f, s, 0.9)) continue;
      let rad = 0.075 + r() * 0.05;
      const n = 2 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const s2 = s + (r() - 0.5) * 0.55, y2 = y - 0.25 - r() * 0.3;
        if (inCave(f, s2, y2, 0)) break;
        b.limb('bark', tone.root, [s, y, S + 0.03], [s2, y2, S + (k % 2 ? 0.05 : 0.01)], rad, rad * 0.68, { seg: 5 });
        s = s2; y = y2; rad *= 0.68;
      }
    }
    b.m.identity();

    for (let s = -S + 0.1; s < S; s += 0.17) { // turf over the rim
      const size = 0.5 + r() * 0.38, lim = S - size / 2 - 0.02; // no card may stick out past a corner
      const [x, z] = at(Math.max(-lim, Math.min(lim, s)));
      if (wet(x, z)) continue;
      sprites.add(x + out[0] * 0.05, height(x, z) + 0.03, z + out[1] * 0.05, r() > 0.5 ? turf[0] : turf[1], size, { hang: 1, sway: 0.5, delay: 0.5 + r() * 0.4, along: [out[1], -out[0]] });
    }
    for (let i = 0; i < vines; i++) {
      const s = lerp(-S + 0.3, S - 0.3, r());
      if (inGap(f, s, 0.8)) continue;
      const len = 0.5 + r() * 1.35, n = new THREE.Vector3(out[0], 0.25, out[1]).normalize();
      for (let k = 0; k < len / 0.14; k++) {
        const [x, z] = at(s + Math.sin(k * 0.6 + i) * 0.13);
        leaves.add(new THREE.Vector3(x + out[0] * 0.08, lift(s) - 0.05 - k * 0.14, z + out[1] * 0.08), n, { ramp: vine, size: 0.38 - 0.16 * ((k * 0.14) / len), sway: 0.35, delay: 0.9 + k * 0.06, tone: -0.06 });
      }
    }
  }

  // the underside, broken out of the ground: shards hang down, longest near the middle of each side, and a few float free
  const u = rng(seed + 400);
  for (let i = 0; i < 120; i++) {
    const x = (u() * 2 - 1) * (S - 0.12), z = (u() * 2 - 1) * (S - 0.12), edge = S - Math.max(Math.abs(x), Math.abs(z));
    if (edge > 1.5) continue;
    const len = 0.22 + u() * u() * 0.95 * (0.5 + 0.5 * Math.cos((Math.min(Math.abs(x), Math.abs(z)) / S) * 2)), rad = 0.16 + u() * 0.26;
    b.add(new THREE.ConeGeometry(Math.min(rad, edge + 0.1), len, 5), 'stone', tone.shard[Math.floor(u() * tone.shard.length)], { p: [x, -H - len / 2 + 0.03, z], r: [PI + (u() - 0.5) * 0.3, u() * 3, (u() - 0.5) * 0.3] });
  }
  for (let i = 0; i < 9; i++) {
    const s = (u() * 2 - 1) * S * 0.8, k = S * (0.72 + u() * 0.2), f = i % 4, rr = 0.06 + u() * 0.09;
    b.rock('stone', tone.shard[i % tone.shard.length], rr, [f % 2 ? (f === 1 ? k : -k) : s, -H - 0.42 - u() * 0.35, f % 2 ? s : f ? -k : k], { r: [u() * 3, u() * 3, 0] });
  }
  return { group, b, r, finish: () => { group.add(b.build('earth')); return group; } };
}

// Turns something modelled in front of face 0 so that it stands in front of face f.
export const faceTurn = (f) => new THREE.Matrix4().makeRotationY((f * PI) / 2);
