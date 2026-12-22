import * as THREE from 'three/webgpu';
import { Builder, lantern } from '../../engine/builder.js';
import { RAMP, SPRITE as P } from './textures.js';
import { S, E, OAK, CHERRY, BEDS, WATER_Y, rng, height, pondD, pathD, pathX, houseD, bedD, lerp } from './layout.js';

const PI = Math.PI;
const TIMBER = '#7a4a36', TIMBER_L = '#a26a45';

// =================================================================== trees
export function buildOak(leaves) {
  const b = new Builder(), r = rng(12), bark = '#8f6248';
  b.limb('bark', bark, [0, -0.15, 0], [0.06, 0.9, -0.02], 0.42, 0.29, { seg: 9 });
  b.limb('bark', bark, [0.06, 0.85, -0.02], [-0.06, 2.1, 0.06], 0.3, 0.23, { seg: 9 });
  b.limb('bark', bark, [-0.06, 2.0, 0.06], [0.1, 3.4, 0], 0.23, 0.12);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; b.limb('bark', bark, [Math.cos(a) * 0.2, 0.35, Math.sin(a) * 0.2], [Math.cos(a) * 0.78, -0.08, Math.sin(a) * 0.78], 0.16, 0.05, { seg: 5 }); }
  const blobs = [
    [0.05, 4.35, 0, 1.12], [-0.95, 3.55, 0.35, 0.98], [0.85, 3.6, 0.55, 0.95], [0.55, 3.5, -0.85, 0.95], [-0.65, 3.65, -0.85, 0.9],
    [-0.1, 3.3, 1.1, 0.82], [-1.55, 2.95, -0.25, 0.62], [1.45, 2.95, -0.1, 0.62], [0.3, 5.0, 0.1, 0.72],
  ];
  for (const [x, y, z, s] of blobs) {
    b.limb('bark', bark, [0, 2.0 + r() * 0.5, 0], [x * 0.8, y - 0.35, z * 0.8], 0.13, 0.06, { seg: 5 });
    b.ball('flat', '#2f6b45', s * 0.68, [x, y, z], { s: [1, 0.84, 1] });
    leaves.blob([OAK.x + x, y, OAK.z + z], s, { ramp: RAMP.oak, size: 0.5, density: 74, delay: 1.7 + (y - 3) * 0.22, tone: (y - 3.7) * 0.07 });
    leaves.blob([OAK.x + x, y, OAK.z + z], s * 0.78, { ramp: RAMP.oak, size: 0.5, density: 60, sway: 0.7, delay: 1.7 + (y - 3) * 0.22, tone: -0.2 });
  }
  // low bough that carries the swing
  b.limb('bark', bark, [-0.02, 1.85, 0.1], [-0.55, 2.45, 1.15], 0.14, 0.09, { seg: 6 });
  b.limb('bark', bark, [-0.55, 2.42, 1.1], [-0.75, 2.55, 1.95], 0.09, 0.06, { seg: 6 });
  leaves.blob([OAK.x - 0.8, 2.72, OAK.z + 2.05], 0.42, { ramp: RAMP.oak, size: 0.42, delay: 2.2 });
  // birdhouse
  b.box('wood', '#e0a050', [0.26, 0.3, 0.24], [0.02, 1.5, 0.4]);
  b.box('flat', '#3a2a34', [0.09, 0.09, 0.03], [0.02, 1.53, 0.53]);
  for (const s of [-1, 1]) b.box('flat', '#c4553f', [0.24, 0.05, 0.34], [0.02 + s * 0.08, 1.71, 0.41], { r: [0, 0, -s * 0.7] });
  const g = b.build('oak');
  g.position.set(OAK.x, 0, OAK.z);
  return g;
}

export function buildSwing() {
  const b = new Builder();
  for (const s of [-1, 1]) b.limb('flat', '#e0c08a', [0, 0, s * 0.27], [0, -1.92, s * 0.27], 0.022, 0.022, { seg: 4 });
  b.box('wood', '#c4804e', [0.28, 0.07, 0.72], [0, -1.93, 0]);
  const g = b.build('swing');
  g.position.set(-0.6, 2.46, 1.42);
  return g;
}

export function buildCherry(leaves) {
  const b = new Builder();
  const L = (a, c, r0, r1) => b.limb('bark', '#7d5060', a, c, r0, r1, { seg: 7 });
  L([0, -0.1, 0], [0.14, 0.75, 0.05], 0.22, 0.15); L([0.14, 0.72, 0.05], [-0.05, 1.45, 0], 0.15, 0.11);
  L([-0.05, 1.4, 0], [-0.4, 2.2, 0.2], 0.1, 0.05); L([-0.05, 1.4, 0], [0.45, 2.2, -0.1], 0.1, 0.05); L([0.1, 0.95, 0.05], [0.6, 1.6, 0.5], 0.08, 0.04);
  for (const [x, y, z, s] of [[0, 2.75, 0, 0.82], [-0.6, 2.25, 0.25, 0.62], [0.6, 2.3, -0.2, 0.62], [0.55, 1.85, 0.6, 0.45], [-0.15, 2.2, -0.6, 0.55], [0.1, 2.25, 0.65, 0.5]]) {
    b.ball('flat', '#d07a9f', s * 0.6, [x, y, z], { s: [1, 0.84, 1] });
    leaves.blob([CHERRY.x + x, y, CHERRY.z + z], s, { ramp: RAMP.cherry, size: 0.42, density: 135, delay: 1.9 + (y - 2) * 0.2, tone: (y - 2.3) * 0.08 });
    leaves.blob([CHERRY.x + x, y, CHERRY.z + z], s * 0.76, { ramp: RAMP.cherry, size: 0.42, density: 110, sway: 0.7, delay: 1.9 + (y - 2) * 0.2, tone: -0.2 });
  }
  const g = b.build('cherry');
  g.position.set(CHERRY.x, 0, CHERRY.z);
  return g;
}

// =================================================================== beds, fence, path, pond furniture
export function buildGarden(leaves, sprites) {
  const b = new Builder(), r = rng(8);

  // raised beds
  for (const bed of BEDS) {
    for (const s of [-1, 1]) {
      b.box('wood', '#a87048', [bed.w + 0.12, 0.2, 0.08], [bed.x, 0.07, bed.z + (s * bed.d) / 2]);
      b.box('wood', '#96613f', [0.08, 0.2, bed.d + 0.04], [bed.x + (s * bed.w) / 2, 0.07, bed.z]);
    }
    b.box('flat', '#54392f', [bed.w, 0.1, bed.d], [bed.x, 0.07, bed.z]);
    for (let i = -1; i <= 1; i++) b.box('flat', '#6a4838', [0.15, 0.05, bed.d - 0.12], [bed.x + i * 0.29, 0.13, bed.z]);
  }
  const row = (bed, id, size, nx, nz, o) => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++)
      sprites.add(BEDS[bed].x + (i - (nx - 1) / 2) * (nx > 2 ? 0.29 : 0.44), 0.13, BEDS[bed].z + (j - (nz - 1) / 2) * (1.32 / nz), id, size * (0.9 + r() * 0.2), o);
  };
  row(0, P.tomato, 0.78, 2, 3, { sway: 0.4 });
  row(1, P.carrot, 0.44, 3, 4);
  row(2, P.cabbage, 0.46, 2, 3, { sway: 0 });

  // picket fence, open at the path
  const fence = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 0.235), a = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i <= n; i++) {
      const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n), y = height(x, z), hh = 0.5 + (i % 2) * 0.05;
      b.box('flat', '#fbf2e2', [0.05, hh, 0.13], [x, y + hh / 2 - 0.03, z], { r: [0, a, 0] });
      b.add(new THREE.ConeGeometry(0.092, 0.11, 4), 'flat', '#ffffff', { p: [x, y + hh + 0.02, z], r: [0, a + PI / 4, 0] });
    }
    for (const y of [0.17, 0.37]) b.box('flat', '#e2d3c4', [0.045, 0.07, len], [(x0 + x1) / 2, y, (z0 + z1) / 2], { r: [0, a, 0] });
  };
  const gate = pathX(E);
  fence(-E, E, gate - 0.62, E); fence(-E, 2.3, -E, E); fence(gate + 0.62, E, 2.3, E);
  fence(-E, -E, -1.4, -E); fence(-E, -E, -E, -0.6);
  for (const s of [-1, 1]) {
    const x = gate + s * 0.62;
    b.box('wood', '#e8d8c4', [0.16, 1.0, 0.16], [x, 0.46, E], { turn: true });
    b.box('flat', '#c4553f', [0.23, 0.08, 0.23], [x, 0.99, E]);
    b.limb('wood', '#e8d8c4', [x, 0.95, E], [x, 1.75, E], 0.05, 0.05, { seg: 5 });
  }
  // rose arch over the gate
  const arch = (t) => [gate + Math.cos(t) * 0.62, 1.7 + Math.sin(t) * 0.42, E];
  for (let i = 0; i < 8; i++) b.limb('wood', '#e8d8c4', arch((i / 8) * PI), arch(((i + 1) / 8) * PI), 0.05, 0.05, { seg: 5 });
  for (let i = 0; i < 130; i++) {
    const t = r(), q = r() < 0.6 ? arch(t * PI) : [gate + (r() > 0.5 ? 0.62 : -0.62), 0.5 + t * 1.25, E];
    const v = new THREE.Vector3(q[0] + (r() - 0.5) * 0.22, q[1] + (r() - 0.5) * 0.2, q[2] + (r() - 0.5) * 0.26);
    const n = new THREE.Vector3(q[0] - gate, q[1] - 1.2, (v.z - E) * 5).normalize(), rose = i % 5 === 0;
    leaves.add(v, n, { ramp: rose ? RAMP.cherry : RAMP.bush, size: rose ? 0.24 : 0.34, sway: 0.4, delay: 2.2 + q[1] * 0.3 });
  }

  // stepping stones
  for (let z = 0.25; z < S - 0.1; z += 0.44) {
    const x = pathX(z) + (r() - 0.5) * 0.22;
    b.cyl('stone', r() > 0.5 ? '#c2b8b8' : '#aea4ae', 0.24 + r() * 0.05, 0.22, 0.09, [x, height(x, z) + 0.03, z], { seg: 7, r: [0, r() * 3, 0], s: [1.1, 1, 0.8] });
  }

  // shore stones
  for (let i = 0; i < 300; i++) {
    const x = lerp(0.4, S - 0.15, r()), z = lerp(0.6, 4.4, r()), d = pondD(x, z);
    if (d < 0 || d > 0.17) continue;
    const s = 0.08 + r() * 0.13;
    b.rock('stone', ['#a79fae', '#8f879c', '#bdb4b8'][Math.floor(r() * 3)], s, [x, height(x, z) + s * 0.2, z], { r: [r() * 3, r() * 3, r() * 3], s: [1.15, 0.75, 1] });
  }
  for (const [x, z, s] of [[S - 0.28, 3.18, 0.32], [S - 0.3, 1.82, 0.36], [S - 0.6, 1.5, 0.24], [0.95, 1.35, 0.3]]) b.rock('stone', '#9b93a6', s, [x, 0.08, z], { r: [s * 9, s * 4, 1], s: [1.1, 0.95, 1] });

  // plank bridge over the stream
  for (let i = 0; i < 6; i++) { const t = i / 5 - 0.5; b.box('wood', i % 2 ? '#b57c50' : '#c48a5a', [0.62, 0.07, 0.24], [4.7, 0.2 - t * t * 0.42, 2.5 + t * 1.42], { r: [t * 0.75, 0, 0] }); }
  for (const s of [-1, 1]) {
    const x = 4.7 + s * 0.3;
    for (const t of [-0.5, 0, 0.5]) b.box('wood', TIMBER, [0.08, 0.5, 0.08], [x, 0.38 - t * t * 0.5, 2.5 + t * 1.42], { turn: true });
    b.limb('wood', TIMBER_L, [x, 0.48, 1.79], [x, 0.62, 2.5], 0.04, 0.04, { seg: 4 });
    b.limb('wood', TIMBER_L, [x, 0.62, 2.5], [x, 0.48, 3.21], 0.04, 0.04, { seg: 4 });
  }

  // lily pads
  for (const [x, z, s] of [[1.75, 1.9, 0.24], [2.05, 1.72, 0.17], [3.05, 3.2, 0.24], [2.7, 3.42, 0.17], [1.5, 2.5, 0.16]])
    b.add(new THREE.CylinderGeometry(s, s, 0.03, 10, 1, false, r() * 6, 5.6), 'flat', '#6cb55a', { p: [x, WATER_Y + 0.02, z] });
  for (const [x, z] of [[1.75, 1.9], [3.05, 3.2]]) sprites.add(x, WATER_Y + 0.03, z, P.lily, 0.42, { sway: 0.1 });

  // bench facing the water
  b.m.makeRotationY(0.25).setPosition(1.9, 0, 0.42);
  b.box('wood', '#c4804e', [1.0, 0.07, 0.34], [0, 0.34, 0]);
  b.box('wood', '#b87448', [1.0, 0.26, 0.06], [0, 0.6, -0.17], { r: [-0.15, 0, 0] });
  for (const s of [-1, 1]) b.box('wood', TIMBER, [0.08, 0.36, 0.3], [s * 0.42, 0.16, 0]);
  b.m.identity();

  // lamp post by the path
  const lx = 0.75, lz = 1.75;
  b.limb('wood', '#5c4654', [lx, -0.05, lz], [lx, 1.5, lz], 0.055, 0.045, { seg: 6 });
  b.box('wood', '#5c4654', [0.38, 0.06, 0.06], [lx + 0.14, 1.48, lz]);
  lantern(b, [lx + 0.27, 1.29, lz], 1.15);

  // letterbox
  b.box('wood', TIMBER_L, [0.08, 0.7, 0.08], [1.25, 0.3, E - 0.3], { turn: true });
  b.box('flat', '#d8483f', [0.24, 0.24, 0.38], [1.25, 0.74, E - 0.3]);
  b.cyl('flat', '#e85a4a', 0.12, 0.12, 0.38, [1.25, 0.86, E - 0.3], { r: [PI / 2, 0, 0], seg: 10 });
  b.box('flat', '#ffd34d', [0.03, 0.2, 0.06], [1.39, 0.95, E - 0.37]);

  // pumpkins
  for (const [x, z, s] of [[-0.5, 3.75, 0.26], [-0.6, 4.25, 0.18], [-0.45, 4.7, 0.22]]) {
    for (let i = 0; i < 6; i++) { const a = (i * PI) / 3; b.ball('flat', i % 2 ? '#ee8434' : '#f89a42', s * 0.62, [x + Math.cos(a) * s * 0.42, s * 0.6, z + Math.sin(a) * s * 0.42], { s: [1, 1.15, 1] }); }
    b.cyl('flat', '#5f8a42', 0.04, 0.025, 0.14, [x, s * 1.32, z], { seg: 5 });
  }
  // watering can
  b.cyl('flat', '#7fb0bc', 0.13, 0.11, 0.24, [-1.75, 0.14, 3.05], { seg: 9 });
  b.limb('flat', '#98c4cc', [-1.66, 0.12, 3.05], [-1.42, 0.32, 3.05], 0.035, 0.03, { seg: 5 });

  // beehives behind the house
  for (const x of [0.0, 0.75]) {
    b.box('wood', '#f0d28a', [0.44, 0.34, 0.4], [x, 0.42, -4.95]); b.box('wood', '#fbe6ac', [0.44, 0.26, 0.4], [x, 0.72, -4.95]);
    b.box('flat', '#8a96a8', [0.52, 0.07, 0.48], [x, 0.88, -4.95]); b.box('flat', '#4a3438', [0.18, 0.05, 0.03], [x, 0.31, -5.16]);
    for (const s of [-1, 1]) b.box('wood', TIMBER, [0.06, 0.3, 0.34], [x + s * 0.17, 0.12, -4.95]);
  }

  // boulders, chopping block and axe
  for (const [x, z, s] of [[4.95, -0.75, 0.36], [5.25, -0.3, 0.22], [1.1, -3.75, 0.28]]) b.rock('stone', '#a199ac', s, [x, s * 0.4, z], { r: [s * 7, s * 13, 0.4], s: [1.15, 0.85, 1] });
  b.cyl('bark', '#96694c', 0.27, 0.22, 0.32, [1.35, 0.12, -2.0], { seg: 9 });
  b.cyl('flat', '#ecc792', 0.2, 0.2, 0.02, [1.35, 0.29, -2.0], { seg: 9 });
  b.cyl('flat', '#c89a68', 0.1, 0.1, 0.025, [1.35, 0.292, -2.0], { seg: 8 });
  b.limb('wood', '#b87a4c', [1.4, 0.3, -2.0], [1.72, 0.72, -1.95], 0.025, 0.025, { seg: 4 });
  b.box('flat', '#c4c8d8', [0.2, 0.15, 0.05], [1.4, 0.36, -2.0], { r: [0, 0, 0.6] });
  return b.build('garden');
}

// =================================================================== shrubs and flowers
export function planting(leaves, sprites) {
  const r = rng(31);
  const spread = (v) => (Math.abs(v) > 3.9 ? v + Math.sign(v) * 0.68 : v); // edge planting follows the rim
  const bush = (x, z, s, ramp = RAMP.bush, bloom) => {
    x = spread(x); z = spread(z);
    const y = height(x, z);
    leaves.blob([x, y + s * 0.55, z], [s, s * 0.82, s], { ramp, size: 0.36, density: 95, sway: 0.5, delay: 1.3 + Math.hypot(x, z) * 0.1, floor: y + 0.04 });
    leaves.blob([x, y + s * 0.5, z], [s * 0.7, s * 0.55, s * 0.7], { ramp, size: 0.4, density: 60, sway: 0.3, delay: 1.3, tone: -0.35, floor: y });
    if (bloom !== undefined) for (let i = 0; i < 7; i++) {
      const a = r() * 6.28, q = r() * 0.8;
      sprites.add(x + Math.cos(a) * q * s, y + s * (1.25 - q * 0.7) - 0.12, z + Math.sin(a) * q * s, bloom, 0.32, { sway: 0.4, delay: 2.2 + r() * 0.4 });
    }
  };
  bush(-3.95, 0.05, 0.42); bush(1.15, -0.55, 0.36, RAMP.lime); bush(-0.05, 0.1, 0.32, RAMP.bush, P.rose);
  bush(-4.25, -0.3, 0.34, RAMP.lime); bush(4.5, 0.75, 0.36, RAMP.bush, P.rose); bush(4.45, 4.35, 0.42, RAMP.lime); bush(3.75, 4.5, 0.32, RAMP.bush, P.daisy);
  bush(4.35, -4.4, 0.46, RAMP.hedge); bush(1.7, -4.4, 0.5, RAMP.hedge); bush(2.5, -4.55, 0.38); bush(-0.75, -4.4, 0.42, RAMP.lime); bush(-4.35, 2.15, 0.3);
  bush(4.6, -1.55, 0.36, RAMP.bush, P.bluebell);

  // drifts of one kind read better than an even sprinkle
  const drift = (x, z, rad, n, ids, size, o) => {
    x = spread(x); z = spread(z); rad *= 1.12; n = Math.round(n * 1.25);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, q = Math.sqrt(r()) * rad, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q;
      if (Math.abs(px) > S - 0.12 || Math.abs(pz) > S - 0.12 || pondD(px, pz) < 0.2 || pathD(px, pz) < 0.08 || houseD(px, pz) < 0.12 || bedD(px, pz) < 0.12) continue;
      sprites.add(px, height(px, pz) - 0.02, pz, ids[Math.floor(r() * ids.length)], size * (0.85 + r() * 0.3), o);
    }
  };
  drift(-3.0, 0.35, 0.65, 15, [P.lavender], 0.62); drift(-0.75, 1.0, 0.5, 9, [P.daisy], 0.46); drift(0.9, 3.4, 0.55, 15, [P.tulip], 0.52); drift(1.3, 4.35, 0.4, 5, [P.daisy], 0.44);
  drift(2.6, 4.55, 0.8, 15, [P.bluebell, P.daisy], 0.46); drift(1.0, 0.75, 0.55, 8, [P.buttercup], 0.42); drift(3.1, 0.35, 0.7, 14, [P.buttercup, P.daisy], 0.44); drift(3.3, -1.5, 0.9, 15, [P.bluebell], 0.46);
  drift(-4.3, -2.3, 0.5, 14, [P.lavender], 0.6); drift(-4.3, -3.7, 0.5, 9, [P.tulip], 0.5); drift(-2.9, -4.3, 0.8, 14, [P.daisy, P.buttercup], 0.46); drift(4.5, -2.7, 0.5, 7, [P.daisy], 0.44);
  drift(-2.0, 1.6, 0.6, 10, [P.buttercup, P.daisy], 0.44); drift(0.9, 2.55, 0.4, 7, [P.lavender], 0.54);
  drift(OAK.x, OAK.z, 0.95, 9, [P.fern], 0.62); drift(OAK.x + 0.4, OAK.z + 0.5, 0.7, 5, [P.mushroom], 0.36, { sway: 0 }); drift(1.0, -3.2, 0.5, 6, [P.fern], 0.55); drift(4.6, 1.2, 0.35, 5, [P.fern], 0.5);
  for (let i = 0; i < 4; i++) sprites.add(-4.95 + i * 0.52, 0.02, E - 0.25, P.sunflower, 1.08 + r() * 0.22, { sway: 0.8 });

  // reeds stand in the shallows
  for (let i = 0; i < 170; i++) {
    const a = r() * 6.28, x = 2.45 + Math.cos(a) * 1.7, z = 2.45 + Math.sin(a) * 1.5, d = pondD(x, z);
    if (d > 0.12 || d < -0.22 || x > 3.7 || (x < 2.3 && z < 2.6 && z > 1.3) || r() > 0.24) continue;
    sprites.add(x, Math.max(WATER_Y - 0.04, height(x, z)), z, P.reed, 0.72 + r() * 0.3);
  }
  // mushrooms on the ledges of the cube
  for (const [x, y, z] of [[3.1, -1.0, S + 0.08], [S + 0.08, -1.3, -2.2], [-S - 0.08, -1.1, 3.4]]) sprites.add(x, y, z, P.mushroom, 0.36, { sway: 0 });
}
