import * as THREE from 'three/webgpu';
import { Builder } from '../../engine/builder.js';
import { S, WATER_Y, BURROW_Y, rng, height, clamp, lerp } from './layout.js';

const PI = Math.PI;
const turn = (a, b, k) => { let d = (b - a) % (PI * 2); if (d > PI) d -= PI * 2; if (d < -PI) d += PI * 2; return a + d * k; };

function hen(body, wing) {
  const root = new THREE.Group();
  const b = new Builder();
  b.ball('flat', body, 0.17, [0, 0.2, 0], { s: [0.85, 0.85, 1.1] });
  b.ball('flat', wing, 0.1, [0.13, 0.21, -0.01], { s: [0.4, 0.75, 1.2] }); b.ball('flat', wing, 0.1, [-0.13, 0.21, -0.01], { s: [0.4, 0.75, 1.2] });
  b.box('flat', wing, [0.06, 0.18, 0.1], [0, 0.32, -0.17], { r: [-0.5, 0, 0] });
  for (const s of [-1, 1]) b.box('flat', '#f0a030', [0.03, 0.1, 0.03], [s * 0.06, 0.04, 0]);
  root.add(b.build());
  const h = new Builder();
  h.box('flat', body, [0.12, 0.2, 0.12], [0, 0.07, 0.03]); h.box('flat', '#e83c3c', [0.04, 0.08, 0.12], [0, 0.2, 0.03]);
  h.box('flat', '#ffb030', [0.05, 0.05, 0.08], [0, 0.1, 0.12]); h.box('flat', '#e83c3c', [0.04, 0.06, 0.03], [0, 0.03, 0.1]);
  for (const s of [-1, 1]) h.box('flat', '#2a1d27', [0.02, 0.035, 0.035], [s * 0.06, 0.13, 0.06]);
  const head = h.build(); head.position.set(0, 0.26, 0.13); root.add(head);
  root.userData.head = head;
  return root;
}

function duck(k, body, headC) {
  const b = new Builder();
  b.ball('flat', body, 0.2, [0, 0.07, 0], { s: [0.8, 0.6, 1.2] });
  b.box('flat', body, [0.12, 0.08, 0.12], [0, 0.14, -0.22], { r: [0.5, 0, 0] });
  b.ball('flat', headC, 0.1, [0, 0.27, 0.17], {}); b.box('flat', headC, [0.09, 0.14, 0.09], [0, 0.18, 0.15]);
  b.box('flat', '#ffa42e', [0.09, 0.035, 0.11], [0, 0.25, 0.28]);
  for (const s of [-1, 1]) b.box('flat', '#221822', [0.02, 0.035, 0.035], [s * 0.09, 0.29, 0.2]);
  const g = b.build(); g.scale.setScalar(k);
  return g;
}

function cat() {
  const g = new THREE.Group(), b = new Builder(), c = '#f0a050', d = '#d07c38';
  b.ball('flat', c, 0.2, [0, 0.12, 0], { s: [1.25, 0.72, 0.85] });
  for (const x of [-0.1, 0.02, 0.13]) b.box('flat', d, [0.04, 0.04, 0.24], [x, 0.25, 0]);
  b.ball('flat', c, 0.125, [-0.2, 0.15, 0.1], {});
  for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.05, 0.1, 4), 'flat', d, { p: [-0.2 + s * 0.065, 0.28, 0.09] });
  b.box('flat', '#fff0d8', [0.09, 0.05, 0.05], [-0.2, 0.11, 0.21]); for (const s of [-1, 1]) b.box('flat', '#5a3028', [0.05, 0.02, 0.02], [-0.2 + s * 0.05, 0.17, 0.22]);
  const body = b.build(); g.add(body);
  const t = new Builder();
  t.limb('flat', d, [0, 0, 0], [0.05, -0.16, 0.05], 0.04, 0.035, { seg: 5 }); t.limb('flat', '#fff0d8', [0.05, -0.15, 0.05], [0.0, -0.27, 0.06], 0.035, 0.03, { seg: 5 });
  const tail = t.build(); tail.position.set(0.22, 0.08, 0.14); g.add(tail);
  g.userData = { body, tail };
  return g;
}

function bunny() {
  const g = new THREE.Group(), b = new Builder(), c = '#fff4e6';
  b.ball('flat', c, 0.24, [0, 0.2, 0], { s: [0.9, 0.85, 1.05] }); b.ball('flat', '#ffffff', 0.08, [0, 0.2, -0.26]);
  b.ball('flat', c, 0.17, [0, 0.46, 0.12]); b.box('flat', '#f59ab0', [0.05, 0.035, 0.03], [0, 0.45, 0.285]);
  for (const s of [-1, 1]) { b.box('flat', '#3a2230', [0.035, 0.055, 0.03], [s * 0.08, 0.5, 0.26]); b.ball('flat', c, 0.08, [s * 0.12, 0.05, 0.17], { s: [0.8, 0.6, 1.3] }); }
  g.add(b.build());
  const ears = [-1, 1].map((s) => { const e = new Builder(); e.box('flat', c, [0.08, 0.3, 0.05], [0, 0.14, 0]); e.box('flat', '#f7b0c0', [0.04, 0.2, 0.02], [0, 0.14, 0.03]); const m = e.build(); m.position.set(s * 0.07, 0.58, 0.08); g.add(m); return m; });
  g.userData = { ears };
  return g;
}

function butterfly(c1, c2) {
  const g = new THREE.Group(), wings = [-1, 1].map((s) => {
    const b = new Builder();
    b.box('flat', c1, [0.15, 0.012, 0.13], [s * 0.085, 0, 0.05]); b.box('flat', c2, [0.11, 0.012, 0.1], [s * 0.065, 0, -0.07]);
    const m = b.build(); g.add(m); return m;
  });
  g.userData = { wings };
  return g;
}

export function makeCritters(scene) {
  const r = rng(88), all = new THREE.Group();
  scene.add(all);

  const roost = { x: -0.95, z: 1.75, r: 0.85 };
  const hens = [['#fffaf0', '#e8dccc', 1], ['#c87848', '#a05a38', 0.95], ['#ffe07a', '#f5c84e', 0.5], ['#ffe07a', '#f5c84e', 0.5]].map(([a, b, k], i) => {
    const g = hen(a, b); g.scale.setScalar(k); all.add(g);
    return { g, k, x: roost.x + (i - 1.5) * 0.3, z: roost.z + (i % 2) * 0.3, a: i, tx: roost.x, tz: roost.z, wait: 1 + r() * 2, hop: 0, peck: 0, lead: i === 2 ? 0 : i === 3 ? 0 : -1 };
  });

  const ducks = [duck(1, '#fdf8f0', '#2f8a5c'), duck(0.55, '#ffe07a', '#ffe88e'), duck(0.55, '#ffe07a', '#ffe88e')];
  ducks.forEach((d) => all.add(d));
  const kitty = cat(); kitty.position.set(1.95, 0.375, 0.42); kitty.rotation.y = 0.25; all.add(kitty);
  const bun = bunny(); bun.position.set(-1.72, BURROW_Y + 0.05, S - 0.75); bun.rotation.y = 0.25; all.add(bun);
  const flies = [['#ffb03a', '#ff7f3a', -2.9, 0.6], ['#8fd0ff', '#5a9cf0', 1.0, 3.3], ['#fff2f8', '#ffb8d4', 3.0, 0.3], ['#ffe45e', '#ffc23a', -2.6, 3.7], ['#c8a0ff', '#9a70e8', 3.4, -1.3]].map(([a, b, x, z], i) => {
    const g = butterfly(a, b); all.add(g); return { g, x, z, i, px: x, pz: z };
  });

  const at = new THREE.Vector3();
  return (time, dt, grow) => {
    all.visible = grow > 2.2;
    const pop = clamp((grow - 2.2) / 0.5);
    for (const h of hens) {
      const lead = h.lead >= 0 ? hens[h.lead] : null;
      if (lead) { const o = h === hens[2] ? 0.7 : -0.7; h.tx = lead.x - Math.sin(lead.a + o) * 0.36; h.tz = lead.z - Math.cos(lead.a + o) * 0.36; }
      const dx = h.tx - h.x, dz = h.tz - h.z, d = Math.hypot(dx, dz);
      if (h.wait > 0 && !lead) {
        h.wait -= dt; h.peck += dt;
        if (h.wait <= 0) { const a = r() * 6.28, q = Math.sqrt(r()) * roost.r; h.tx = roost.x + Math.cos(a) * q; h.tz = roost.z + Math.sin(a) * q; h.peck = 0; }
      } else if (d > (lead ? 0.1 : 0.06)) {
        const v = Math.min(d, (lead ? 0.6 : 0.42) * dt);
        h.x += (dx / d) * v; h.z += (dz / d) * v; h.hop += dt * 13; h.a = turn(h.a, Math.atan2(dx, dz), 1 - Math.exp(-dt * 7)); h.peck = 0;
      } else if (!lead) { h.wait = 1.6 + r() * 3.5; } else h.peck += dt;
      const moving = h.peck === 0;
      h.g.position.set(h.x, height(h.x, h.z) + (moving ? Math.abs(Math.sin(h.hop)) * 0.045 : 0), h.z);
      h.g.rotation.set(0, h.a, moving ? Math.sin(h.hop) * 0.08 : 0);
      const target = moving ? Math.sin(h.hop * 2) * 0.12 : Math.max(0, Math.sin(h.peck * 5.5)) * (Math.sin(h.peck * 0.9) > -0.2 ? 1.25 : 0);
      const hd = h.g.userData.head; hd.rotation.x = lerp(hd.rotation.x, target, 1 - Math.exp(-dt * 18)); hd.position.y = 0.26 - hd.rotation.x * 0.06;
      h.g.scale.setScalar(h.k * pop);
    }
    ducks.forEach((d, i) => {
      const a = time * 0.26 - i * 0.52 - (i ? 0.1 : 0), q = 0.66 + Math.sin(a * 2) * 0.1;
      d.position.set(2.3 + Math.cos(a) * q * 1.1, WATER_Y - 0.01 + Math.sin(time * 1.9 + i * 1.4) * 0.018, 2.5 + Math.sin(a) * q * 0.8);
      d.rotation.set(Math.sin(time * 1.9 + i) * 0.05, -a, Math.sin(time * 1.5 + i) * 0.05);
    });
    const br = Math.sin(time * 1.7);
    kitty.userData.body.scale.set(1, 1 + br * 0.035, 1); kitty.userData.tail.rotation.z = Math.sin(time * 1.1) * 0.35 * (0.5 + 0.5 * Math.sin(time * 0.37));
    bun.scale.set(1, 1 + Math.sin(time * 2.4) * 0.025, 1);
    bun.userData.ears.forEach((e, i) => { e.rotation.z = (i ? -0.12 : 0.12) + Math.pow(Math.max(0, Math.sin(time * 0.9 + i * 0.7)), 24) * 0.5 * (i ? -1 : 1); e.rotation.x = -0.15; });
    for (const f of flies) {
      const k = time * 0.5 + f.i * 2.3;
      const x = f.x + Math.sin(k * 1.1) * 0.75 + Math.sin(k * 2.7) * 0.2, z = f.z + Math.cos(k * 0.9) * 0.7 + Math.cos(k * 2.3) * 0.2;
      at.set(x, 0.85 + Math.sin(k * 1.9) * 0.28 + Math.sin(time * 9 + f.i) * 0.03, z);
      f.g.rotation.y = turn(f.g.rotation.y, Math.atan2(x - f.px, z - f.pz), 1 - Math.exp(-dt * 5));
      f.px = x; f.pz = z; f.g.position.copy(at);
      const w = Math.sin(time * 15 + f.i * 2) * 0.95 + 0.25;
      f.g.userData.wings[0].rotation.z = -w; f.g.userData.wings[1].rotation.z = w;
    }
  };
}
