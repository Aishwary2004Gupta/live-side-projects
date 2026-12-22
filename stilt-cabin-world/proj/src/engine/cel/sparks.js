// Particles for things that happen: stars, dots of light, rings, sheets of paper, petals and puffs of dust. One draw call for all of them.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, cos, dot, float, length, max, mix, pow, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl';

export const SHAPE = { star: 0, dot: 1, ring: 2, paper: 3, petal: 4, puff: 5 };
const c0 = new THREE.Color(), colors = new Map(), rgb = (c) => { if (!colors.has(c)) colors.set(c, c0.set(c).toArray()); return colors.get(c); };

export function createSparks(n = 700) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex([0, 1, 2, 1, 3, 2]); geo.instanceCount = n;
  const attr = (name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; }, A = attr('iA'), B = attr('iB'), D = attr('iD'); // place + size, colour + shape, turn + flutter + strength
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), a = attribute('iA', 'vec4'), b = attribute('iB', 'vec4'), d = attribute('iD', 'vec4'), q = attribute('position', 'vec3'), p = varying(q.xy), kind = varying(b.w), tint = varying(b.xyz), power = varying(d.z);
  m.vertexNode = Fn(() => { const s = sin(d.x), c = cos(d.x), k = vec2(q.x.mul(d.y), q.y); return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(a.xyz, 1)).add(vec4(vec2(k.x.mul(c).sub(k.y.mul(s)), k.x.mul(s).add(k.y.mul(c))).mul(a.w), 0, 0))); })();
  const is = (i) => step(abs(kind.sub(i)), 0.5), l = length(p);
  m.opacityNode = Fn(() => {
    const star = smoothstep(1, 0.86, pow(abs(p.x).add(0.0001), 0.55).add(pow(abs(p.y).add(0.0001), 0.55))), dots = smoothstep(0.4, 0.32, l).add(pow(float(1).sub(l).max(0), 2.4).mul(0.6)), ring = smoothstep(0.1, 0.05, abs(l.sub(0.86))), paper = step(abs(p.x), 0.62).mul(step(abs(p.y), 0.8)), petal = smoothstep(1, 0.9, length(p.mul(vec2(1, 1.9)))), puff = smoothstep(0.98, 0.92, l);
    return star.mul(is(0)).add(dots.mul(is(1))).add(ring.mul(is(2))).add(paper.mul(is(3))).add(petal.mul(is(4))).add(puff.mul(is(5))).clamp(0, 1).mul(power);
  })();
  m.colorNode = Fn(() => {
    const core = max(is(0).mul(smoothstep(0.42, 0.2, l)), is(1).mul(smoothstep(0.26, 0.18, l))), lines = is(3).mul(step(abs(p.x), 0.42)).mul(step(0.55, sin(p.y.mul(17)))), shade = is(5).mul(step(dot(p, vec2(-0.5, 0.8)), -0.12));
    return mix(mix(tint, vec3(1), core.mul(0.85)), tint.mul(vec3(0.62, 0.66, 0.78)), max(lines, shade));
  })();
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 8;

  const P = Array.from({ length: n }, () => ({ life: 0 })); let next = 0, busy = false;
  // at: [x, y, z]. out: speed away from it, up: speed upwards, flat: keep the burst level. ring: start on a circle of this size. swirl, pull: turn round `at` and move towards it. fall: gravity
  function emit({ at, n: count = 1, shape = 'star', color = '#fff', size = 0.12, life = 1, out = 1, up = 0, flat = false, ring = 0, box = 0, swirl = 0, pull = 0, fall = 0, drag = 1, spin = 2, flutter = 0, grow = 0, power = 1, wind = 0 }) {
    for (let i = 0; i < count; i++) {
      const o = P[next]; next = (next + 1) % n; const an = Math.random() * 6.283, el = flat ? 0 : Math.asin(Math.random() * 2 - 1), s = out * (0.45 + Math.random() * 0.75), k = ring * (0.92 + Math.random() * 0.16);
      Object.assign(o, { x: at[0] + Math.cos(an) * k + (Math.random() - 0.5) * box, y: at[1] + (Math.random() - 0.5) * box * 0.6, z: at[2] + Math.sin(an) * k + (Math.random() - 0.5) * box, vx: Math.cos(an) * Math.cos(el) * s + wind * 0.86, vy: Math.sin(el) * s + up * (0.6 + Math.random() * 0.7), vz: Math.sin(an) * Math.cos(el) * s + wind * 0.51, cx: at[0], cz: at[2], swirl, pull, fall, drag, spin: (Math.random() - 0.5) * 2 * spin, turn: spin ? Math.random() * 6.28 : 0, flutter, grow, power, shape: SHAPE[shape], c: rgb(Array.isArray(color) ? color[Math.floor(Math.random() * color.length)] : color), size: size * (0.6 + Math.random() * 0.8), life: life * (0.65 + Math.random() * 0.7), age: 0 });
    }
    busy = true;
  }
  // one ring of light that opens on the spot, facing the viewer
  const ping = (at, color, size = 1, life = 0.6) => { emit({ at, shape: 'ring', color, size: 0.001, life, out: 0, spin: 0 }); const o = P[(next + n - 1) % n]; Object.assign(o, { size: size * 0.15, grow: size / life, life }); };
  function update(dt) {
    if (!busy) return; let any = false;
    for (let i = 0; i < n; i++) {
      const o = P[i]; if (o.life <= 0) { A.array[i * 4 + 3] = 0; continue; }
      any = true; o.age += dt; if (o.age >= o.life) { o.life = 0; A.array[i * 4 + 3] = 0; continue; }
      const e = Math.exp(-o.drag * dt); o.vx *= e; o.vz *= e; o.vy = o.vy * e - o.fall * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.turn += o.spin * dt; o.size += o.grow * dt;
      if (o.swirl || o.pull) { const w = o.swirl * dt, c = Math.cos(w), s = Math.sin(w), k = Math.exp(-o.pull * dt), x = (o.x - o.cx) * k, z = (o.z - o.cz) * k; o.x = o.cx + x * c - z * s; o.z = o.cz + x * s + z * c; }
      const t = o.age / o.life, k = o.grow ? 1 : Math.min(1, o.age / 0.1) * (1 - t ** 3);
      A.array.set([o.x, o.y, o.z, o.size * k], i * 4); B.array.set([o.c[0], o.c[1], o.c[2], o.shape], i * 4); D.array.set([o.turn, o.flutter ? Math.cos(o.age * o.flutter + i) : 1, o.power * (o.grow ? 1 - t * t : Math.min(1, (1 - t) * 4)), 0], i * 4);
    }
    A.needsUpdate = B.needsUpdate = D.needsUpdate = true; busy = any;
  }
  return { mesh, emit, ping, update };
}
