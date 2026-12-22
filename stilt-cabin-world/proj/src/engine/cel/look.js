// The drawn look: cel shading, ink outlines, coloured lamps, wind and grass, all in TSL. One look belongs to one world; its style (colours, bands, grass) comes from the world.
import * as THREE from 'three/webgpu';
import { paintSky, skyNode } from './sky.js';
import { STUDIO } from '../../studio.js';
import { Fn, abs, atan, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, dot, float, floor, fract, fwidth, int, length, max, min, mix, modelWorldMatrix, mx_noise_float, normalWorld, normalize, positionGeometry, positionWorld, pow, screenCoordinate, shadow, sin, smoothstep, step, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';

const col = (c) => vec3(...new THREE.Color(c).toArray());
const WIND = vec2(0.86, 0.51);
const random = (r) => () => (r = (r * 16807) % 2147483647) / 2147483647;

export function createLook(st, sun) {
  const U = {
    time: uniform(0), yaw: uniform(0.78), ink: uniform(st.ink), grow: uniform(99), breath: uniform(1), lens: uniform(new THREE.Vector2(0.34, 0.19)), edge: uniform(new THREE.Vector2()), // breath: how hard the magic burns
    lamps: Array.from({ length: 6 }, () => ({ at: uniform(new THREE.Vector3(0, -99, 0)), color: uniform(new THREE.Color('#fff')), power: uniform(0), reach: uniform(1) })),
  };
  const lit = shadow(sun), C = Object.fromEntries(Object.entries(st.c).map(([k, v]) => [k, col(v)])), ink = col(st.inkColor), fog = st.sky ? skyNode(paintSky(st.sky), U.yaw, U.lens, U.edge, st.sky.sides) : col(st.fog), key = col(st.key || '#ffffff'), tint = col(st.tint), sunDir = vec3(...new THREE.Vector3(...st.sun).normalize().toArray());
  const [edge, soft, high] = st.ramp, shadowed = () => smoothstep(0.18, 0.82, lit);
  // dusk: { near, far, dark }: the light of the block does not reach far; between near and far everything sinks into the colour of the night, before the mist takes it
  const dusk = st.dusk && col(st.dusk.dark), haze = (c, P) => { const d = length(P.xz); return mix(dusk ? c.mul(mix(vec3(1), dusk, smoothstep(st.dusk.near, st.dusk.far, d))) : c, fog, smoothstep(st.near, st.far, d)); };
  const bands = (x, n, s) => { const v = x.mul(n), f = floor(v); return f.add(smoothstep(0.5 - s, 0.5 + s, v.sub(f))).div(n); };

  // every lamp lights in rings, as a painter would lay it down
  const lamplight = (P, N, s) => {
    let sum = vec3(0);
    for (const l of U.lamps) { const d = l.at.sub(P), q = length(d).add(0.001), k = float(1).sub(q.div(l.reach)).max(0).mul(dot(N, d.div(q)).mul(0.5).add(0.5)).mul(l.power).clamp(0, 1); sum = sum.add(l.color.mul(bands(k, 4, s))); }
    return sum.mul(st.glow);
  };
  const cel = (base, N, P) => {
    const n = dot(N, sunDir).add(mx_noise_float(P.mul(vec3(2.2, 3.8, 2.2))).mul(st.paint)); // the edge of the shade as a brush leaves it
    const sh = shadowed(), t = smoothstep(edge - soft, edge + soft, n).mul(sh), h = smoothstep(high - soft, high + soft, n).mul(sh);
    let c = mix(base.mul(tint), base.mul(key), t).add(base.mul(h).mul(st.light)).add(base.mul(0.75).add(0.05).mul(lamplight(P, N, 0.07)));
    const V = normalize(cameraPosition.sub(P)), f = float(1).sub(dot(N, V).max(0));
    c = c.add(base.mul(col(st.fill)).mul(t.oneMinus()).mul(smoothstep(0.42, 0.5, dot(N, V).add(N.y.mul(0.25))).mul(0.6).add(0.4))); // a little light from the viewer, so that shade keeps its shapes
    c = c.add(col(st.rim[0]).mul(smoothstep(0.62, 0.62 + soft + 0.04, f)).mul(N.y.mul(0.5).add(0.5)).mul(st.rim[1]).mul(base.add(0.12)));
    return c;
  };

  // ---- solid things. tone: square root of the colour, and in w how much it shines by itself. hull: which way the ink goes, and how far.
  // places: matrices of a rig (see rig.js), or nothing for a model that stands where its mesh stands
  const materials = (places) => {
    const M = places ? places.element(int(attribute('part', 'float'))) : null, tone = attribute('tone', 'vec4'), fh = attribute('hull', 'vec3');
    const put = (p) => (M ? M.mul(vec4(p, 1)).xyz : p), N = M ? normalize(varying(M.mul(vec4(attribute('normal', 'vec3'), 0)).xyz)) : normalize(normalWorld), P = positionWorld;
    const body = new THREE.MeshBasicNodeMaterial(), outline = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }), flame = new THREE.MeshBasicNodeMaterial();
    if (M) body.positionNode = put(positionGeometry);
    body.colorNode = Fn(() => { const b = tone.xyz.mul(tone.xyz); return haze(mix(cel(b, N, P), b.mul(1.1), tone.w), P); })();
    outline.positionNode = put(positionGeometry.add(fh.mul(U.ink)));
    outline.colorNode = Fn(() => haze(ink, P))();
    // flames: hull holds height within the flame, a seed and its size
    flame.positionNode = Fn(() => { const f = U.time.mul(7).add(fh.y.mul(40)), k = fh.x.mul(fh.z); return put(positionGeometry.add(vec3(sin(f.add(fh.x.mul(3))).mul(k).mul(0.34), sin(f.mul(1.3)).mul(k).mul(0.3), cos(f.mul(0.8).add(fh.x.mul(2.5))).mul(k).mul(0.3)))); })();
    flame.colorNode = Fn(() => { const b = tone.xyz.mul(tone.xyz), k = smoothstep(0.6, 0.68, dot(N, normalize(cameraPosition.sub(P)))); return mix(b, mix(b, vec3(1), 0.78), k); })();
    // soft light round flames and lamps: iA place and size, iC colour
    const halo = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), hq = attribute('position', 'vec3'), ha = attribute('iA', 'vec4'), hv = varying(hq.xy);
    halo.vertexNode = Fn(() => { const m = M ? M : modelWorldMatrix, v = cameraViewMatrix.mul(m.mul(vec4(ha.xyz, 1))), s = ha.w.mul(min(length(m.mul(vec4(1, 0, 0, 0)).xyz), length(m.mul(vec4(0, 1, 0, 0)).xyz))).mul(sin(U.time.mul(6).add(ha.x.mul(31))).mul(0.05).add(1)); return cameraProjectionMatrix.mul(v.add(vec4(hq.xy.mul(s), s.mul(0.4), 0))); })();
    halo.colorNode = varying(attribute('iC', 'vec3')); halo.opacityNode = Fn(() => { const k = float(1).sub(length(hv)).max(0); return k.mul(k).mul(k).mul(0.62); })();
    return { body, outline, flame, halo };
  };
  const still = materials(null), sets = new Map(), rigged = (kind, places) => { if (!sets.has(places)) sets.set(places, materials(places)); return sets.get(places)[kind]; };

  // ---- wind: how far it bends something at p. A rolling gust, a small shiver, and whoever walks there.
  const gust = (p) => { const q = p.mul(0.17).sub(WIND.mul(U.time.mul(0.36))); return smoothstep(-0.25, 0.55, mx_noise_float(vec3(q.x, U.time.mul(0.06), q.y)).add(mx_noise_float(vec3(q.x.mul(2.7), 7, q.y.mul(2.7))).mul(0.35))); };
  const bend = (p, rnd, g, push) => {
    let b = WIND.mul(g.mul(0.85).add(0.1).add(sin(U.time.mul(2.6).add(rnd.mul(6.28)).add(p.x.mul(1.1)).add(p.y.mul(0.7))).mul(g.mul(0.14).add(0.05)))).mul(st.grass.sway);
    for (const u of push) { const d = p.sub(u.xy), l = length(d).add(0.001); b = b.add(d.div(l.add(0.35)).mul(float(1).sub(smoothstep(u.z.mul(0.25), u.z, l))).mul(1.9)); } // soft in the middle, or blades whip round under a foot
    return b;
  };
  const place = (h, t, b) => { const k = t.mul(t), len = length(b); return vec3(b.x.mul(h).mul(k).mul(0.75), h.mul(t).mul(float(1).sub(min(len.mul(len).mul(0.28), 0.62).mul(t))), b.y.mul(h).mul(k).mul(0.75)); };
  const sprout = (p, wait) => smoothstep(0, 0.9, U.grow.sub(length(p).mul(0.07)).sub(wait));

  const G = st.grass || {}, g = Object.fromEntries(['root', 'mid', 'tip', 'patch', 'wind'].map((k) => [k, col(G[k])]));
  const patch = (p) => smoothstep(-0.2, 0.35, mx_noise_float(vec3(p.x.mul(0.32), 3, p.y.mul(0.32))));
  const shade = (c, P, glow) => haze(mix(c.mul(tint), c, shadowed()).add(c.mul(0.8).add(0.025).mul(glow)), P);

  const ground = new THREE.MeshBasicNodeMaterial();
  ground.colorNode = Fn(() => { const P = positionWorld; return shade(mix(g.root, mix(g.mid, g.patch, patch(P.xz)), 0.35), P, lamplight(P, vec3(0, 1, 0), 0.3)); })();

  // the grey floor of the studio instead of a meadow, as the pixel worlds and the menu have it. Its hairlines meet the edges of the block. size: half the width of the block
  function studio(size) {
    const m = new THREE.MeshBasicNodeMaterial(), T = (size * 2) / STUDIO.tiles, K = (size / 5.75) ** 2;
    m.colorNode = Fn(() => {
      const p = positionWorld.xz, away = dot(p, p), g = p.add(size).div(T), w = fwidth(g).max(0.00001), q = abs(fract(g.sub(0.5)).sub(0.5)).div(w), l = smoothstep(0.35, 1.15, q).oneMinus().mul(smoothstep(0.12, 0.4, w).oneMinus());
      const c = mix(mix(col(STUDIO.far), col(STUDIO.floor), away.div(-190 * K).exp()), col(STUDIO.line), max(l.x, l.y).mul(away.div(-420 * K).exp()).mul(STUDIO.lineStrength));
      const beside = abs(p).sub(size - 0.5), edge = length(max(beside, 0)).add(min(max(beside.x, beside.y), 0)), contact = smoothstep(-0.7, 2.6, edge).mul(0.62).add(0.38), at = p.sub(vec2(-2, 2)), pool = dot(at, at).div(-95 * K).exp();
      const grain = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5).mul(0.0016); // hides the steps of so dark a gradient
      return c.mul(key.mul(pool.mul(st.pool ?? 1)).mul(lit).add(1)).mul(contact).add(grain);
    })();
    return m;
  }

  // spots: x, y, z of every blade. push: uniforms (x, z, reach) of who walks through. wait: seconds before it sprouts.
  function grass(spots, seed, { scale = 1, push = [], wait = 0 } = {}) {
    const S = G.seg, pos = [], idx = [];
    for (let i = 0; i < S; i++) { const t = i / S, w = (1 - t) ** 0.7 * (0.75 + 0.6 * t); pos.push(-w, t, 0, w, t, 0); }
    pos.push(0, 1, 0);
    for (let i = 0; i < S; i++) { const a = i * 2; if (i === S - 1) idx.push(a, a + 1, a + 2); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    const n = spots.length / 3, A = new Float32Array(n * 4), B = new Float32Array(n * 4), rnd = random(seed);
    let fan = 0;
    for (let i = 0; i < n; i++) {
      const k = i % G.clump; if (!k) fan = rnd() * 6.28;
      A.set([spots[i * 3], spots[i * 3 + 1], spots[i * 3 + 2], rnd()], i * 4);
      const a = fan + (k / G.clump) * 6.28, out = 0.28 + rnd() * 0.35;
      B.set([Math.cos(a) * out, Math.sin(a) * out, G.h * scale * (0.65 + rnd() * 0.6) * (scale === 1 && G.tall ? G.tall(spots[i * 3], spots[i * 3 + 2]) : 1), (rnd() - 0.5) * 1.5], i * 4);
    }
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); geo.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); geo.instanceCount = n;
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), a = attribute('iA', 'vec4'), b = attribute('iB', 'vec4'), q = attribute('position', 'vec3');
    const gu = varying(gust(a.xz)), T = varying(q.y), R = varying(a.w), pa = varying(patch(a.xz)), glow = varying(lamplight(modelWorldMatrix.mul(vec4(a.xyz.add(vec3(0, b.z.mul(0.6), 0)), 1)).xyz, vec3(0, 1, 0), 0.3));
    m.positionNode = Fn(() => {
      const turn = U.yaw.add(b.w), side = vec3(cos(turn), 0, sin(turn).negate()), up = sprout(a.xz, wait);
      return a.xyz.add(place(b.z.mul(up), q.y, bend(a.xz, a.w, gust(a.xz), push).add(b.xy))).add(side.mul(q.x.mul(G.w * 0.25 * (scale + 1)).mul(up).mul(smoothstep(12, 34, length(cameraPosition.sub(modelWorldMatrix.mul(vec4(a.xyz, 1)).xyz))).mul(0.5).add(1)))); // far blades are wider, thinner than a pixel they would shimmer
    })();
    m.colorNode = Fn(() => {
      let c = mix(g.root, mix(g.mid, g.patch, pa), smoothstep(0.0, 0.5, T)); c = mix(c, g.tip, smoothstep(0.42, 1.0, T).mul(R.mul(0.36).add(0.5))); c = mix(c, g.wind, smoothstep(0.45, 0.95, gu).mul(smoothstep(0.35, 1, T)).mul(0.44));
      return shade(c, positionWorld, glow.mul(T.mul(0.8).add(0.2)));
    })();
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; return mesh;
  }

  // flower heads on invisible stalks that bend like the blades round them
  function blossoms(spots, seed, size, { scale = 1, push = [], wait = 0 } = {}) {
    const pos = [0, 0, 0], idx = [], P = 5, N = P * 6;
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, q = 0.55 + 0.45 * Math.abs(Math.cos((a * P) / 2)); pos.push(Math.cos(a) * q, Math.sin(a) * q, 0); idx.push(0, i + 1, ((i + 1) % N) + 1); }
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    const rnd = random(seed), n = spots.length / 3, A = new Float32Array(n * 4); for (let i = 0; i < n; i++) A.set([spots[i * 3], spots[i * 3 + 1], spots[i * 3 + 2], rnd()], i * 4);
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); geo.instanceCount = n;
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), a = attribute('iA', 'vec4'), q = attribute('position', 'vec3'), R = varying(a.w), L = varying(length(q.xy));
    m.positionNode = Fn(() => {
      const up = sprout(a.xz, wait + 0.5), s = float(size).mul(a.w.mul(0.6).add(0.7)).mul(up), side = vec3(cos(U.yaw), 0, sin(U.yaw).negate()), back = vec3(sin(U.yaw).negate(), 0, cos(U.yaw).negate());
      return a.xyz.add(place(up.mul(G.h * 1.08 * scale), float(1), bend(a.xz, a.w, gust(a.xz), push))).add(side.mul(q.x).add(vec3(0, 0.62, 0).add(back.mul(0.75)).mul(q.y)).mul(s));
    })();
    m.colorNode = Fn(() => haze(mix(col(st.c.gold), mix(col(G.flower[0]), col(G.flower[1]), step(0.5, R)), step(0.32, L)), positionWorld))();
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; return mesh;
  }

  // ---- magic
  // a well of souls: arms of light turning inwards
  const well = new THREE.MeshBasicNodeMaterial();
  well.colorNode = Fn(() => {
    const p = uv().sub(0.5).mul(2), r = length(p), a = atan(p.y, p.x), s = sin(a.mul(3).add(r.mul(11)).add(U.time.mul(1.9))).add(mx_noise_float(vec3(p.mul(5), U.time.mul(0.6))).mul(0.9)).add(sin(a.mul(5).sub(r.mul(17)).add(U.time.mul(1.1))).mul(0.25));
    const k = smoothstep(-0.14, -0.06, s), h = smoothstep(0.71, 0.79, s.add(float(1).sub(r).mul(0.7)).add(smoothstep(0.88, 0.97, r).mul(1.4)));
    return mix(mix(C.soul.mul(vec3(0.3, 0.48, 0.6)), C.soul, k), C.soul2, h).mul(U.breath.mul(0.12).add(0.9));
  })();
  // curls of wind that draw themselves and vanish
  const curl = (phase, speed, strength = 0.3) => {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.colorNode = vec3(1);
    m.opacityNode = Fn(() => { const t = fract(U.time.mul(speed).add(phase)).mul(2.6).sub(0.6), x = uv().x; return smoothstep(t.sub(0.55), t, x).mul(step(x, t)).mul(strength); })();
    return m;
  };
  const cards = (n, pos, idx, seed) => { const rnd = random(seed), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => rnd()), 4)); geo.instanceCount = n; return geo; };
  const free = (geo, m, order = 0) => { const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = order; return mesh; };
  const QUAD = [[-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], [0, 1, 2, 1, 3, 2]];
  // sparks that climb out of a well, winding round each other
  function souls(n, radius, tall, size) {
    const pos = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785), Math.sin(i * 0.785), 0]).flat(), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), a = attribute('iA', 'vec4'), q = attribute('position', 'vec3'), T = U.time;
    m.positionNode = Fn(() => { const l = fract(a.y.add(T.mul(a.z.mul(0.07).add(0.05)))), an = a.x.mul(6.28).add(l.mul(4)), r = a.w.mul(0.5).add(0.5).mul(mix(float(radius), float(radius * 0.55), l)), side = vec3(cos(U.yaw), 0, sin(U.yaw).negate()); return vec3(cos(an).mul(r), l.mul(tall), sin(an).mul(r)).add(side.mul(q.x).add(vec3(0, 1, 0).mul(q.y)).mul(size).mul(sin(l.mul(3.14))).mul(a.z.add(0.5))); })();
    m.colorNode = mix(C.soul, C.soul2, step(0.5, varying(a.w)));
    return free(cards(n, pos, [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7], 77), m);
  }
  // petals on the wind
  function petals(n) {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), a = attribute('iA', 'vec4'), q = attribute('position', 'vec3'), T = U.time;
    m.positionNode = Fn(() => {
      const side = vec3(cos(U.yaw), 0, sin(U.yaw).negate()), x = fract(a.x.add(T.mul(a.w.mul(0.03).add(0.035)))).sub(0.5).mul(24), z = a.z.sub(0.5).mul(18), y = a.y.mul(5).add(0.5).add(sin(T.mul(1.2).add(a.w.mul(20))).mul(0.4)), sp = T.mul(a.w.mul(3).add(2)).add(a.x.mul(9));
      return vec3(x.mul(WIND.x).sub(z.mul(WIND.y)), y, x.mul(WIND.y).add(z.mul(WIND.x))).add(side.mul(q.x.mul(cos(sp))).add(vec3(0, 1, 0).mul(q.y.add(q.x.mul(sin(sp)).mul(0.7)))).mul(0.075));
    })();
    m.colorNode = mix(col(G.flower[1]), g.wind, step(0.5, varying(a.w)));
    return free(cards(n, [-1, 0, 0, 0, 0.5, 0, 1, 0, 0, 0, -0.5, 0], [0, 1, 3, 1, 2, 3], 78), m);
  }
  // low mist in flat shapes, drifting with the wind. scale: of the group it is put in
  function mist(scale) {
    const all = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const h = 0.3 + i * 0.24, m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), P = positionWorld.xz.div(scale), far = length(P);
      m.colorNode = Fn(() => mix(col(st.fog).mul(1.8).add(0.04), C.soul.mul(0.5), smoothstep(6.5, 1.5, far).mul(0.45)))();
      m.opacityNode = Fn(() => {
        const q = P.mul(0.2).sub(WIND.mul(U.time.mul(0.07 + i * 0.012))), n = mx_noise_float(vec3(q.x, U.time.mul(0.05).add(i * 3.7), q.y)).add(mx_noise_float(vec3(q.x.mul(2.6), i * 5.1, q.y.mul(2.6))).mul(0.45));
        return smoothstep(0.1, 0.16, n).mul(0.55).add(smoothstep(0.36, 0.42, n).mul(0.45)).mul(0.16 * st.mist).mul(st.bank ? smoothstep(5, 15, far).mul(st.bank).add(0.5).mul(smoothstep(26, 19, far)) : smoothstep(19, 11, far)).mul(smoothstep(0, 1.5, U.grow.sub(1)));
      })();
      const s = new THREE.Mesh(new THREE.CircleGeometry(st.bank ? 26 : 19, 48), m); s.rotation.x = -Math.PI / 2; s.position.y = h; s.renderOrder = 2 + i; all.add(s);
    }
    return all;
  }
  // moonbeams: sheets along the light that always face the viewer. wide: how far they are spread; floor: where they end
  function beams(n, wide, floorY, tall) {
    const rnd = random(31), geo = new THREE.InstancedBufferGeometry(), A = new Float32Array(n * 4);
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); geo.setIndex(QUAD[1]);
    for (let i = 0; i < n; i++) A.set([(rnd() - 0.5) * wide, (rnd() - 0.5) * wide, 0.8 + rnd() * 1.9, rnd()], i * 4);
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); geo.instanceCount = n;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), a = attribute('iA', 'vec4'), q = attribute('position', 'vec3'), X = varying(q.x), Y = varying(q.y), R = varying(a.w);
    m.positionNode = Fn(() => { const base = vec3(a.x, floorY, a.y), side = normalize(cross(sunDir, normalize(cameraPosition.sub(base)))); return base.add(sunDir.mul(q.y.mul(tall))).add(side.mul(q.x.mul(a.z).mul(q.y.mul(0.25).add(0.85)))); })();
    m.colorNode = col(st.rim[0]);
    m.opacityNode = Fn(() => { const k = float(1).sub(X.abs()), v = mx_noise_float(vec3(X.mul(1.6).add(R.mul(30)), Y.mul(1.1).sub(U.time.mul(0.03)), U.time.mul(0.11).add(R.mul(9)))).mul(0.8).add(0.55).clamp(0, 1); return k.mul(k).mul(v).mul(smoothstep(0, 0.18, Y)).mul(smoothstep(1, 0.45, Y)).mul(0.17 * st.beams).mul(smoothstep(0, 2, U.grow.sub(1.5))); })();
    return free(geo, m, 9);
  }
  // fireflies: soft points that wander and blink
  function flies(n, { near = 1.5, far = 11, low = 0.45, tall = 1.9, size = 0.17 } = {}) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), a = attribute('iA', 'vec4'), q = attribute('position', 'vec3'), T = U.time, X = varying(q.xy), R = varying(a.w);
    m.positionNode = Fn(() => {
      const an = a.x.mul(6.283), r = a.y.sqrt().mul(far - near).add(near), w = T.mul(a.w.mul(0.3).add(0.25)), side = vec3(cos(U.yaw), 0, sin(U.yaw).negate());
      return vec3(cos(an).mul(r).add(sin(w.add(a.z.mul(20))).mul(0.9)), a.z.mul(tall).add(low).add(sin(w.mul(1.7).add(a.x.mul(30))).mul(0.3)), sin(an).mul(r).add(cos(w.mul(0.8).add(a.x.mul(17))).mul(0.9))).add(side.mul(q.x).add(vec3(0, 1, 0).mul(q.y)).mul(size));
    })();
    m.colorNode = mix(C.soul, C.soul2, smoothstep(0.35, 0.1, length(X)));
    m.opacityNode = Fn(() => { const k = float(1).sub(length(X)).max(0), b = sin(T.mul(R.mul(1.4).add(0.8)).add(R.mul(40))).mul(0.5).add(0.5); return pow(k, 2.6).mul(b.mul(0.85).add(0.1)).add(smoothstep(0.2, 0.12, length(X)).mul(b)); })();
    return free(cards(n, ...QUAD, 53), m, 8);
  }
  return { U, st, sky: st.sky ? fog : null, ...still, rigged, ground, studio, well, grass, blossoms, curl, souls, petals, mist, beams, flies };
}
