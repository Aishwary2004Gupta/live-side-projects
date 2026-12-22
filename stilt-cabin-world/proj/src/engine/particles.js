import * as THREE from 'three/webgpu';
import { attribute, vec3, vec4, sin, cos, fract, mix, step, smoothstep, floor, color, positionGeometry, uv, varying } from 'three/tsl';
import { U, cards, cardMesh, camRight, camUp, beams, noOutline } from './shared.js';
import { rng } from './util.js';

// Every particle is a closed-form function of time, evaluated on the GPU.
const t = U.time;
export const seeds = (n, seed) => { const r = rng(seed), a = []; for (let i = 0; i < n * 4; i++) a.push(r()); return a; };
export const place = (p, w, h = w) => p.add(camRight().mul(positionGeometry.x.mul(w))).add(camUp().mul(positionGeometry.y.mul(h)));
export const additive = () => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  m.mrtNode = noOutline();
  return m;
};

// motes that light up inside the rays
export function dust(tint = '#ffe2a0') {
  const n = 230, a = attribute('iA', 'vec4'), m = additive();
  const life = t.mul(a.w.mul(0.12).add(0.05));
  const p = vec3(
    a.x.sub(0.5).mul(16).add(sin(t.mul(0.31).add(a.w.mul(40))).mul(0.6)),
    fract(a.y.add(life.mul(0.2))).mul(11).sub(3),
    a.z.sub(0.5).mul(16).add(cos(t.mul(0.27).add(a.x.mul(40))).mul(0.6)),
  );
  const y = fract(a.y.add(life.mul(0.2)));
  const glow = beams(p).mul(smoothstep(0, 0.12, y)).mul(smoothstep(1, 0.8, y)).mul(sin(t.mul(1.1).add(a.x.mul(60))).mul(0.3).add(0.7));
  m.positionNode = place(p, U.px.mul(step(0.8, a.w).add(1)).mul(step(0.05, glow)));
  m.colorNode = vec4(color(tint).mul(varying(glow).mul(0.85)), 1);
  return cardMesh(cards(n, { iA: [seeds(n, 1), 4] }), m, false);
}

// drops thrown up where something falls into a basin
export function splash(at, tones = ['#ffffff', '#9fe8ea']) {
  const n = 46, a = attribute('iA', 'vec4'), m = new THREE.MeshBasicNodeMaterial();
  const k = fract(t.div(a.y.mul(0.35).add(0.55)).add(a.x)), th = a.z.mul(6.283), v = a.w.mul(0.55).add(0.25);
  const p = vec3(...at).add(vec3(cos(th).mul(0.16), 0, sin(th).mul(0.34)))
    .add(vec3(cos(th).mul(v).mul(k).mul(0.8), k.mul(a.y.mul(1.4).add(1.5)).sub(k.mul(k).mul(2.7)), sin(th).mul(v).mul(k)));
  m.positionNode = place(p, U.px.mul(step(0.55, a.y).add(1)).mul(step(1.6, U.grow)));
  m.colorNode = mix(color(tones[0]), color(tones[1]), varying(step(0.5, a.w)));
  m.mrtNode = noOutline();
  return cardMesh(cards(n, { iA: [seeds(n, 5), 4] }), m, false);
}

// twinkling stars: `put(count, () => [x, y, z], colour)` for every place that has them
export function sparkles(fill) {
  const r = rng(15), at = [], col = [];
  fill((n, f, c) => { for (let i = 0; i < n; i++) { at.push(...f()); const k = new THREE.Color(c); col.push(k.r, k.g, k.b); } }, r);
  const n = at.length / 3, a = attribute('iA', 'vec4'), m = additive();
  const k = fract(t.mul(a.x.mul(0.18).add(0.22)).add(a.y));
  const s = smoothstep(0, 0.05, k).mul(smoothstep(0.14, 0.07, k)).mul(step(2.6, U.grow));
  const size = floor(s.mul(2.99)).mul(2).add(1).mul(step(0.02, s)); // 1, 3 or 5 pixels
  m.positionNode = place(attribute('iAt', 'vec3'), U.px.mul(size));
  const c = floor(uv().mul(varying(size))).sub(varying(size).sub(1).div(2)).abs();
  m.maskNode = c.x.lessThan(0.5).or(c.y.lessThan(0.5));
  m.colorNode = vec4(varying(attribute('iCol', 'vec3')).mul(1.5), 1);
  return cardMesh(cards(n, { iA: [seeds(n, 7), 4], iAt: [at, 3], iCol: [col, 3] }), m, false);
}
