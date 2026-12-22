import * as THREE from 'three/webgpu';
import { Builder, glowColor, lantern } from '../../engine/builder.js';
import { RAMP, SPRITE } from './textures.js';
import { HOUSE, rng, noise } from './layout.js';

const PI = Math.PI;
const STONE = '#a59ca6', TIMBER = '#7a4a36', TIMBER_L = '#a26a45', PLASTER = '#f6e6c8', CREAM = '#fff3dc';

export function buildHouse(leaves, sprites) {
  const b = new Builder(), r = rng(3);
  const { w: W, d: D } = HOUSE, X = W / 2, Z = D / 2, h0 = 0.32, h1 = 2.25, rise = 1.75;
  const wx = (x) => x + HOUSE.x, wz = (z) => z + HOUSE.z;

  b.box('stone', STONE, [W + 0.16, h0 + 0.5, D + 0.16], [0, h0 / 2 - 0.25, 0]);
  b.box('plaster', PLASTER, [W, h1 - h0, D], [0, (h0 + h1) / 2, 0]);
  for (const s of [-1, 1]) {
    const g = new THREE.BufferGeometry();
    const a = [s * X, h1, -Z], c = [s * X, h1, Z], t = [s * X, h1 + rise, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(s > 0 ? [...c, ...a, ...t] : [...a, ...c, ...t], 3));
    g.computeVertexNormals();
    b.add(g, 'plaster', PLASTER);
  }

  // timber frame
  const beam = (size, p, o) => b.box('wood', TIMBER, size, p, o);
  for (const x of [-X, X]) for (const z of [-Z, Z]) beam([0.2, h1 - h0, 0.2], [x, (h0 + h1) / 2, z], { turn: true });
  for (const z of [-Z, Z]) { beam([W + 0.2, 0.17, 0.12], [0, h1 - 0.08, z]); beam([W + 0.12, 0.13, 0.1], [0, h0 + 0.05, z]); }
  for (const x of [-X, X]) {
    beam([0.12, 0.18, D + 0.2], [x, h1 - 0.03, 0]);
    beam([0.1, 0.13, D + 0.1], [x, h0 + 0.05, 0]);
    beam([0.1, rise - 0.25, 0.15], [x, h1 + rise / 2 - 0.1, 0], { turn: true });
    beam([0.1, 0.13, D * 0.52], [x, h1 + 0.78, 0]);
    for (const s of [-1, 1]) beam([0.1, 0.95, 0.12], [x, h0 + 0.5, s * (Z - 0.42)], { r: [s * -0.72, 0, 0], turn: true });
  }

  // roof: overlapping shingles, course by course
  const run = Z + 0.42, len = Math.hypot(run, rise * (run / Z)), ang = Math.atan2(rise, Z), rows = 9, over = 0.36;
  const ridgeY = h1 + rise + 0.1, ca = Math.cos(ang), sa = Math.sin(ang);
  const tones = ['#b8503f', '#c66249', '#a6453e', '#d07a56', '#93393c'];
  for (const s of [-1, 1]) {
    b.box('flat', '#5e2d33', [W + over * 2 - 0.08, 0.1, len], [0, ridgeY - (sa * len) / 2 - 0.05, (s * ca * len) / 2], { r: [s * ang, 0, 0] });
    for (let i = 0; i < rows; i++) {
      const along = (i + 0.52) * (len / rows), n = 15, tw = (W + over * 2) / n;
      for (let j = 0; j < n; j++) {
        const x = -X - over + (j + 0.5 + (i % 2 ? 0.25 : -0.25)) * tw;
        const moss = noise(x * 1.1 + 5 + s * 9, i * 0.45) + (r() - 0.5) * 0.5 > 0.86;
        const c = moss ? ['#7c8a48', '#8f9c52'][Math.floor(r() * 2)] : tones[Math.floor(r() * r() * 5)];
        const lift = 0.055 + r() * 0.02;
        b.box('tile', c, [tw * 1.01, 0.075, (len / rows) * 1.22], [x, ridgeY - sa * along + ca * lift, s * (ca * along + sa * lift)], { r: [s * (ang - 0.1), (r() - 0.5) * 0.05, 0], k: 1 - (rows - i) * 0.008 });
      }
    }
  }
  for (let j = 0; j < 11; j++) b.cyl('flat', j % 2 ? '#a8443c' : '#bb5040', 0.14, 0.14, 0.45, [-X - over + 0.22 + j * 0.43, ridgeY + 0.03, 0], { r: [0, 0, PI / 2], seg: 6 });
  for (const x of [-X - over + 0.03, X + over - 0.03]) for (const s of [-1, 1])
    b.box('wood', TIMBER_L, [0.09, 0.2, len + 0.04], [x, ridgeY - (sa * len) / 2 - 0.03, (s * ca * len) / 2], { r: [s * ang, 0, 0] });

  // chimney
  b.box('stone', STONE, [0.62, 2.1, 0.62], [1.05, h1 + 1.35, -0.72]);
  b.box('stone', '#8d8494', [0.78, 0.16, 0.78], [1.05, h1 + 2.42, -0.72]);
  b.cyl('flat', '#c4694a', 0.17, 0.14, 0.28, [1.05, h1 + 2.62, -0.72], { seg: 8 });

  // windows; `face` turns the unit so that it looks along +z
  const win = (x, y, z, face, w = 0.68, h = 0.74, { shutters = true, box = true } = {}) => {
    b.m.makeRotationY(face).setPosition(x, y, z);
    b.box('wood', CREAM, [w + 0.16, h + 0.16, 0.1], [0, 0, 0.02]);
    b.box('glow', glowColor('#ffc766', 1.55), [w, h, 0.04], [0, 0, 0.065]);
    b.box('glow', glowColor('#fff0b0', 1.7), [w * 0.42, h * 0.38, 0.045], [-w * 0.25, h * 0.27, 0.066]);
    b.box('wood', CREAM, [0.055, h, 0.06], [0, 0, 0.08]);
    b.box('wood', CREAM, [w, 0.055, 0.06], [0, 0.04, 0.08]);
    if (shutters) for (const s of [-1, 1]) {
      b.box('wood', '#4f8f8c', [0.24, h + 0.12, 0.07], [s * (w / 2 + 0.22), 0, 0.05]);
      for (const k of [-1, 1]) b.box('flat', '#3a7072', [0.16, 0.05, 0.08], [s * (w / 2 + 0.22), k * h * 0.22, 0.055]);
    }
    if (box) {
      b.box('wood', '#a8643f', [w + 0.3, 0.17, 0.24], [0, -h / 2 - 0.16, 0.15]);
      const v = new THREE.Vector3();
      for (let i = 0; i < 6; i++) {
        v.set(-w / 2 - 0.02 + (i * (w + 0.04)) / 5, -h / 2 - 0.08, 0.17 + (i % 2) * 0.06).applyMatrix4(b.m);
        sprites.add(wx(v.x), v.y, wz(v.z), [SPRITE.rose, SPRITE.buttercup, SPRITE.rose, SPRITE.daisy][i % 4], 0.36, { delay: 2.3 + i * 0.05, sway: 0.5 });
      }
    }
    b.m.identity();
  };
  const sill = 1.35, plain = { shutters: false, box: false };
  win(0.62, sill, Z, 0, 0.95);
  win(X, sill, 0.35, PI / 2, 0.8);
  win(X, h1 + 0.4, 0, PI / 2, 0.42, 0.42, plain);
  win(-X, sill, -0.3, -PI / 2, 0.7);
  win(-X, h1 + 0.4, 0, -PI / 2, 0.42, 0.42, plain);
  win(-0.95, sill, -Z, PI);
  win(0.75, sill, -Z, PI);

  // door, steps and porch
  const dx = -0.78;
  b.box('stone', '#8d8494', [0.98, 1.62, 0.12], [dx, h0 + 0.72, Z + 0.01]);
  b.cyl('stone', '#8d8494', 0.49, 0.49, 0.12, [dx, h0 + 1.45, Z + 0.01], { r: [PI / 2, 0, 0], seg: 14 });
  b.box('wood', '#3f8178', [0.74, 1.42, 0.12], [dx, h0 + 0.7, Z + 0.05], { turn: true });
  b.cyl('wood', '#3f8178', 0.37, 0.37, 0.12, [dx, h0 + 1.4, Z + 0.05], { r: [PI / 2, 0, 0], seg: 14 });
  b.cyl('glow', glowColor('#ffd070', 1.5), 0.13, 0.13, 0.13, [dx, h0 + 1.3, Z + 0.06], { r: [PI / 2, 0, 0], seg: 10 });
  b.box('flat', '#ffcf5a', [0.08, 0.08, 0.08], [dx + 0.25, h0 + 0.68, Z + 0.14]);
  for (const y of [0.3, 1.05]) b.box('flat', '#35595a', [0.5, 0.07, 0.05], [dx - 0.1, h0 + y, Z + 0.12]);
  b.box('stone', '#b5adb4', [1.25, 0.32, 0.5], [dx, 0.1, Z + 0.3]);
  b.box('stone', '#a8a0aa', [1.5, 0.16, 0.42], [dx, 0.04, Z + 0.66]);
  const ph = h0 + 2.08;
  for (const s of [-1, 1]) {
    b.box('wood', TIMBER_L, [0.1, 1.95, 0.1], [dx + s * 0.62, 1.12, Z + 0.72], { turn: true });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
      b.box('tile', tones[Math.floor(r() * 4)], [0.29, 0.07, 0.27], [dx + s * (0.12 + i * 0.2), ph + 0.36 - i * 0.145, Z + 0.1 + j * 0.24], { r: [0, 0, -s * 0.52] });
    b.box('wood', TIMBER, [0.92, 0.1, 0.08], [dx + s * 0.38, ph + 0.13, Z + 0.93], { r: [0, 0, -s * 0.63] });
  }
  b.box('wood', TIMBER, [1.34, 0.1, 0.1], [dx, ph - 0.03, Z + 0.72]);
  lantern(b, [dx + 0.84, 1.55, Z + 0.24], 1.15);
  b.box('flat', '#46364a', [0.05, 0.05, 0.22], [dx + 0.84, 1.78, Z + 0.14]);

  // rain barrel and firewood against the gable
  const gx = X + 0.36;
  b.cyl('wood', '#a86f48', 0.23, 0.23, 0.62, [gx, 0.28, 1.1], { seg: 10, turn: true });
  for (const y of [0.42, 0.14]) b.cyl('flat', '#5a5468', 0.25, 0.25, 0.06, [gx, y, 1.1], { seg: 10 });
  b.cyl('flat', '#3f9fb8', 0.19, 0.19, 0.02, [gx, 0.6, 1.1], { seg: 10 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 7 - i; j++) {
    const z = -1.35 + j * 0.2 + i * 0.1, y = 0.1 + i * 0.17;
    b.cyl('bark', '#9a6848', 0.1, 0.1, 0.5, [X + 0.38, y, z], { r: [0, 0, PI / 2], seg: 7 });
    b.cyl('flat', r() > 0.5 ? '#ecc792' : '#dcb07c', 0.078, 0.078, 0.52, [X + 0.38, y, z], { r: [0, 0, PI / 2], seg: 7 });
  }

  const g = b.build('house');
  g.position.set(HOUSE.x, 0, HOUSE.z);

  // ivy on two corners and across the back
  const iv = (x, y, z, nx, nz) => leaves.add(new THREE.Vector3(wx(x), y, wz(z)), new THREE.Vector3(nx, 0.35, nz).normalize(), { ramp: RAMP.ivy, size: 0.36, sway: 0.25, delay: 2.0 + y * 0.35 });
  for (let i = 0; i < 95; i++) { const y = r() * 2.6; iv(X + 0.09, y, -Z + Math.pow(r(), 1.4) * (1.35 - y * 0.35), 1, 0.1); }
  for (let i = 0; i < 45; i++) { const y = r() * 2.2; iv(-X + Math.pow(r(), 1.5) * (0.7 - y * 0.15), y, Z + 0.1, 0.1, 1); }
  for (let i = 0; i < 110; i++) { const y = r() * 2.3; iv(X - r() * (1.3 - Math.abs(y - 1) * 0.4), y, -Z - 0.09, 0, -1); }
  return g;
}
