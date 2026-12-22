import * as THREE from 'three/webgpu';
import { glowColor, lantern, crystals } from '../../engine/builder.js';
import { block } from '../../engine/block.js';
import { RAMP, SPRITE, sideTexture } from './textures.js';
import { S, height, pondD, POOL_Y, BURROW_Y, GEODE_Y, MINE_Y } from './layout.js';

const PI = Math.PI;
const TIMBER = '#7a4a36', TIMBER_L = '#a26a45';

// openings in the four sides
const CAVES = [
  { f: 1, s: -2.5, y: POOL_Y - 0.35, w: 1.35, h: 2.05, d: 2.0, c: '#7a7390', mat: 'stone' },
  { f: 0, s: -1.35, y: BURROW_Y, w: 1.25, h: 1.4, d: 1.6, c: '#8a5c44', mat: 'flat' },
  { f: 3, s: 0.5, y: GEODE_Y - 1.2, w: 1.5, h: 2.4, d: 1.9, c: '#372a58', mat: 'stone', round: true },
  { f: 2, s: 1.0, y: MINE_Y, w: 0.95, h: 2.1, d: 2.6, c: '#5e5468', mat: 'stone', frame: true },
];

// The block of earth and what is dug into its sides.
export function buildCube(ground, leaves, sprites) {
  const { b, r, finish } = block({
    ground, side: sideTexture, height, caves: CAVES, leaves, sprites, gap: { f: 1, s: -2.5 }, wet: (x, z) => pondD(x, z) < 0.1,
    turf: [SPRITE.drip, SPRITE.drip2], vine: RAMP.ivy,
    tone: { rim: (f) => ['#b08a6c', '#8f88a2', '#8f88a2', '#8478a0'][f], boulder: (y) => (y > -1.45 ? '#b59275' : y > -2.3 ? '#a89a9a' : y > -3.4 ? '#8d859a' : '#6e6788'), root: '#a87b58', shard: ['#5f5878', '#6e6788', '#4e4866'] },
  });

  // --- grotto: basin and cyan crystals
  b.m.makeTranslation(0, POOL_Y + 5, 0);
  b.add(new THREE.SphereGeometry(1.28, 12, 6, 0, PI * 2, PI / 2, PI / 2), 'stone', '#837c98', { p: [S - 0.02, -4.98, 2.5], s: [1, 0.72, 1] });
  for (let i = 0; i <= 11; i++) {
    const a = -PI / 2 + (i / 11) * PI;
    b.rock('stone', i % 2 ? '#9a93ab' : '#857d98', 0.2 + r() * 0.05, [S + Math.cos(a) * 1.2, -4.97, 2.5 + Math.sin(a) * 1.2], { r: [r() * 3, r() * 3, 0], s: [1, 0.8, 1] });
  }
  const cyan = ['#2fb6d8', '#4fe0f0', '#b5fbff'];
  crystals(b, [S - 0.5, -5.05, 3.35], [0.25, 1, 0.1], cyan, 7, 1.15, r);
  crystals(b, [S - 0.55, -5.05, 1.6], [0.3, 1, -0.15], ['#2f8fd8', '#4fc4f0', '#c0f0ff'], 6, 0.95, r);
  crystals(b, [S, -5.75, 0.3], [1, 0.8, 0.2], cyan, 4, 0.55, r);

  // --- burrow with a lamp, a shelf and carrots
  b.m.makeTranslation(0, BURROW_Y + 3.5, 0);
  const z0 = S - 0.75;
  b.box('wood', '#b07a50', [0.95, 0.06, 0.26], [-1.0, -2.72, S - 1.12]);
  for (const [x, c] of [[-1.3, '#e0705a'], [-1.05, '#6fb0c8'], [-0.8, '#e8c25a']]) b.cyl('flat', c, 0.07, 0.07, 0.17, [x, -2.6, S - 1.1], { seg: 6 });
  b.cyl('flat', '#c85a5a', 0.55, 0.55, 0.03, [-1.7, -3.47, z0], { seg: 14 });
  b.cyl('flat', '#f0d0a0', 0.4, 0.4, 0.035, [-1.7, -3.465, z0], { seg: 14 });
  for (let i = 0; i < 6; i++) b.add(new THREE.ConeGeometry(0.06, 0.34, 6), 'flat', '#f58a3c', { p: [-0.55 + (i % 3) * 0.13, -3.42 + Math.floor(i / 3) * 0.1, S - 0.35], r: [PI / 2, 0, 0.1] });
  b.limb('flat', '#4a3a3a', [-1.35, -2.05, S - 0.5], [-1.35, -2.35, S - 0.5], 0.015, 0.015, { seg: 4 });
  lantern(b, [-1.35, -2.5, S - 0.5]);

  // --- geode
  b.m.makeTranslation(0, GEODE_Y + 4.35, 0);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2, x = 0.5 + Math.cos(a) * 1.05, y = -4.35 + Math.sin(a) * 0.85;
    crystals(b, [-S + 0.75 + r() * 0.5, y, x], [-0.7, -Math.sin(a), -Math.cos(a)], ['#7a3fd0', '#a86bf0', '#e8c8ff'], 5, 0.8, r);
  }
  crystals(b, [-S + 1.5, -4.4, 0.5], [-1, 0.1, 0], ['#8a4ae0', '#c08aff', '#f4e0ff'], 7, 0.9, r);

  // --- mine: timber frame, rails and a cart of gold
  b.m.identity();
  const mx = -1.0, my = MINE_Y, mz = -S;
  for (const s of [-1, 1]) {
    b.box('wood', TIMBER_L, [0.2, 2.05, 0.24], [mx + s * 0.92, my + 1.02, mz - 0.03], { turn: true });
    b.box('wood', TIMBER, [0.12, 0.6, 0.14], [mx + s * 0.68, my + 1.82, mz], { r: [0, 0, s * 0.8] });
    b.box('flat', '#b8b4c8', [0.06, 0.07, 2.4], [mx + s * 0.32, my + 0.1, mz + 0.55]);
  }
  b.box('wood', '#b87a50', [2.3, 0.24, 0.3], [mx, my + 2.12, mz - 0.05]);
  b.box('stone', '#7d7592', [2.3, 0.22, 0.75], [mx, my - 0.1, mz - 0.3]);
  for (let i = 0; i < 5; i++) b.box('wood', TIMBER, [0.95, 0.05, 0.12], [mx, my + 0.04, mz - 0.5 + i * 0.4]);
  b.box('wood', '#8a6a5a', [0.78, 0.42, 0.85], [mx, my + 0.5, mz + 0.35]);
  b.box('flat', '#6a6478', [0.84, 0.07, 0.91], [mx, my + 0.72, mz + 0.35]);
  for (const x of [-0.33, 0.33]) for (const z of [0.08, 0.62]) b.cyl('flat', '#4e4860', 0.13, 0.13, 0.06, [mx + x, my + 0.24, mz + z], { r: [0, 0, PI / 2], seg: 8 });
  for (let i = 0; i < 9; i++) b.rock(i % 3 ? 'flat' : 'glow', i % 3 ? '#f0b83c' : glowColor('#ffd060', 1.3), 0.14, [mx + (r() - 0.5) * 0.5, my + 0.8 + r() * 0.1, mz + 0.35 + (r() - 0.5) * 0.55], { r: [r() * 3, r() * 3, 0] });
  lantern(b, [mx, my + 1.82, mz - 0.12]);

  return finish();
}
