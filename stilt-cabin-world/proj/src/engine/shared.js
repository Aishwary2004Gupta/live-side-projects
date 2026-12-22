import * as THREE from 'three/webgpu';
import {
  uniform, vec2, vec3, vec4, float, Fn, attribute, cameraWorldMatrix, cameraPosition, positionGeometry, sin, cos, mrt, texture, screenCoordinate,
  transformNormalToView, floor, fract, mix, clamp, smoothstep, varying, positionWorld, length,
} from 'three/tsl';
import { H, rng } from './util.js';
import { STUDIO } from '../studio.js';

export const U = {
  time: uniform(0),
  sun: uniform(new THREE.Vector3(0, 1, 0)),
  sunRight: uniform(new THREE.Vector3(1, 0, 0)),
  sunUp: uniform(new THREE.Vector3(0, 0, 1)),
  px: uniform(0.05),     // world size of one screen pixel
  grow: uniform(99),     // seconds since the intro started
  floor: uniform(-H - STUDIO.hover.gap), // height of the studio floor. The block stays where it is; the floor and the camera sink and rise.
  show: uniform(0),      // 0: empty studio, 1: a world is lit
  veil: uniform(0),      // 1 hides the world while its shaders compile
  cut: uniform(0),       // for menu pictures: 1 only the block, 2 only its shadow, on a clear background
  // the light of the current world
  rayDim: uniform(new THREE.Color('#ffc47c')), rayLit: uniform(new THREE.Color('#ffefc8')), pool: uniform(new THREE.Vector3(3.4, 2.7, 1.9)),
};

// 4x4 ordered dither, 0..1
export const bayer = Fn(() => {
  const p = floor(screenCoordinate.xy);
  const b = (a) => { const f = floor(a); return fract(f.x.div(2).add(f.y.mul(f.y).mul(0.75))); };
  return b(p.mul(0.5)).mul(0.25).add(b(p)).add(0.03125);
});

export const wind = (p) => {
  const t = U.time;
  const gust = sin(t.mul(0.45).add(p.x.mul(0.25))).mul(0.35).add(0.75);
  return sin(t.mul(1.5).add(p.x.mul(0.7)).add(p.z.mul(0.5))).mul(0.62).add(sin(t.mul(2.7).add(p.x.mul(1.9)).sub(p.z.mul(1.3))).mul(0.28)).mul(gust);
};

// overshooting pop used by everything that sprouts in the intro
export const pop = (delay, dur = 0.8) => {
  const t = clamp(U.grow.sub(delay).div(dur), 0, 1).sub(1);
  return t.mul(t).mul(t.mul(2.4).add(1.4)).add(1);
};

// Two unrelated tiling cloud patterns (red, green). Values are spread evenly over 0..1, so a threshold is also a share of the area.
const N = 128;
function clouds(seed) {
  const r = rng(seed), out = new Float32Array(N * N);
  for (let cells = 4, amp = 1; cells <= 32; cells *= 2, amp *= 0.55) {
    const g = Array.from({ length: cells * cells }, r), at = (x, y) => g[(y % cells) * cells + (x % cells)], ease = (f) => f * f * f * (f * (f * 6 - 15) + 10);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / N) * cells, v = (y / N) * cells, i = Math.floor(u), j = Math.floor(v), fu = ease(u - i), fv = ease(v - j);
      out[y * N + x] += amp * ((at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv);
    }
  }
  Array.from(out.keys()).sort((p, q) => out[p] - out[q]).forEach((k, rank) => { out[k] = rank / (N * N - 1); });
  return out;
}
const cloudData = new Uint8Array(N * N * 4), red = clouds(11), green = clouds(29);
for (let i = 0; i < N * N; i++) cloudData.set([red[i] * 255, green[i] * 255, 0, 255], i * 4);
const cloudTex = new THREE.DataTexture(cloudData, N, N);
cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
cloudTex.minFilter = cloudTex.magFilter = THREE.LinearFilter;
cloudTex.needsUpdate = true;
export const cloud = (q) => texture(cloudTex, q).level(0);

// The key light: a wide soft spot on the garden, falling through gaps in foliage far overhead.
// The same gaps shape the rays in the air and the patches where they land.
// `q` is the position across the light, measured from an axis through AIM; `h` is the height along it.
export const SPOT = 8.7, FAR = 46; // the lamp hangs FAR units up, so rays open out a little on their way down
export const AIM = new THREE.Vector3(0, -0.5, 0);
const inside = (edge0, edge1, x) => smoothstep(edge0, edge1, x).oneMinus();
export const across = (p) => { const d = p.sub(AIM); return vec2(d.dot(U.sunRight), d.dot(U.sunUp)); };
export const along = (p) => p.sub(AIM).dot(U.sun);
export const open = (q, h) => q.mul(float(FAR).div(float(FAR).sub(h)));
export const spot = (q) => inside(SPOT * 0.55, SPOT * 1.1, length(q.mul(vec2(0.94, 1.12))));
// large gaps drift slowly, small ones flutter across them: rays widen, split and fade by themselves
export const gaps = (q) => {
  const t = U.time;
  const big = cloud(q.mul(0.043).add(vec2(t.mul(0.0045), t.mul(-0.003)))).r;
  const small = cloud(q.mul(0.125).add(vec2(t.mul(-0.017), t.mul(0.011)))).g;
  return smoothstep(0.56, 0.8, big.mul(0.62).add(small.mul(0.38))).mul(smoothstep(1.8, 3.6, U.grow));
};
// haze that rolls through the light, 0.35..1.35
export const haze = (p) => {
  const t = U.time;
  const a = cloud(vec2(p.x.add(p.y.mul(0.6)), p.z.sub(p.y.mul(0.5))).mul(0.06).add(vec2(t.mul(0.012), t.mul(0.006)))).g;
  const b = cloud(vec2(p.x.sub(p.z.mul(0.7)), p.y.add(p.z.mul(0.3))).mul(0.15).add(vec2(t.mul(0.021), t.mul(-0.028)))).r;
  return a.mul(0.6).add(b.mul(0.4)).add(0.35);
};
export const beams = (p) => gaps(open(across(p), along(p)));

export const noOutline = () => mrt({ normal: vec4(0) });
export const outline = (n, k) => mrt({ normal: vec4(n, k) });

const quad = new THREE.PlaneGeometry(1, 1);
export function cards(count, attrs) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('normal', quad.attributes.normal);
  geo.setAttribute('uv', quad.attributes.uv);
  for (const [k, [arr, n]] of Object.entries(attrs)) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(arr), n));
  geo.instanceCount = count;
  return geo;
}
export function cardMesh(geo, mat, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}

export const camRight = () => cameraWorldMatrix.element(0).xyz;
export const camUp = () => cameraWorldMatrix.element(1).xyz;
// Moves a point to the nearest corner of the pixel grid, so a sprite keeps its exact shape while it travels over the screen.
export const snap = (p) => {
  const d = p.sub(cameraPosition), off = (axis) => { const v = d.dot(axis).div(U.px); return axis.mul(floor(v.add(0.5)).sub(v).mul(U.px)); };
  return p.add(off(camRight())).add(off(camUp()));
};
export const camBack = () => cameraWorldMatrix.element(2).xyz;
export const sunNormal = () => transformNormalToView(U.sun);
export const upNormal = () => transformNormalToView(vec3(0, 1, 0));

// Soft shadow with a fixed tap pattern. The stock filter turns its pattern per pixel, which shows as noise in art this coarse.
export const SPAN = 20; // width of the shadow map in world units
export const steadyShadow = Fn(({ depthTexture, shadowCoord }) => {
  const sum = float(0).toVar();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = Math.sqrt((i + 0.5) / n) * 0.0042; // share of the shadow map, about 0.08 units
    sum.addAssign(texture(depthTexture, shadowCoord.xy.add(vec2(Math.cos(a) * r, Math.sin(a) * r))).compare(shadowCoord.z));
  }
  const q = vec2(shadowCoord.x.sub(0.5), float(0.5).sub(shadowCoord.y)).mul(SPAN).toVar();
  const h = float(24).sub(shadowCoord.z.mul(49)); // from the shadow camera's range, see main.js
  return sum.div(n).mul(gaps(open(q, h)).mul(1.0).add(0.8)).mul(mix(float(0.45), float(1), spot(q)));
});
