// The place a drawn world floats in: its own sun or moon, over the grey studio floor or a wide meadow in the wind.
import * as THREE from 'three/webgpu';
import { Fn, float, length, mix, pass, screenUV, smoothstep, uniform, uv, vec2, vec4 } from 'three/tsl';
import { createLook } from './look.js';
import { createRig } from './rig.js';
import { createSparks } from './sparks.js';
import { STUDIO } from '../../studio.js';
import { H } from '../util.js';

// Everything on the meadow is modelled for a small block and enlarged by SIZE.
export const SIZE = 1.7, GAP = 2.3;

export function createStage(st) {
  if (st.studio) st = { ...st, fog: STUDIO.far, near: 90, far: 150 }; // studio: half the width of the block. The world floats over the grey floor of the menu then, without meadow, mist or sky
  const scene = new THREE.Scene(), wide = st.wide || 1, middle = st.middle ?? -0.75, hill = st.hill || (() => 0), B = 13 * wide, deep = st.below ?? H + GAP, hover = st.hover || 1; // below: how far down the meadow lies; hover: how much more than usual it floats.  wide: how much wider than usual the block is. middle: height the camera looks at. hill(x, z): the lie of the meadow
  const sun = new THREE.DirectionalLight('#fff', 1); sun.position.set(...st.sun).normalize().multiplyScalar(30 * wide); sun.castShadow = true; sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, { left: -B, right: B, top: B, bottom: -B, near: 1, far: 70 }); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.035; sun.shadow.radius = 1;
  sun.target.position.set(1.2, -2.2, -1.2); sun.position.add(sun.target.position); const lamp = new THREE.Group(); lamp.add(sun, sun.target); scene.add(lamp); // the sun floats with the block, or the steps of the shadow map crawl over it
  const look = createLook(st, sun), { U } = look, meadow = new THREE.Group(), pushes = Array.from({ length: 3 }, () => uniform(new THREE.Vector3(99, 99, 1))), pushTop = [uniform(new THREE.Vector3(99, 99, 1))];
  meadow.scale.setScalar(SIZE); meadow.position.y = -deep; scene.add(meadow);
  if (st.studio) { const f = new THREE.Mesh(new THREE.CircleGeometry(120, 64).rotateX(-Math.PI / 2), look.studio(st.studio)); f.position.y = -deep; scene.add(f, look.beams(7, 15 * wide, -deep, 26 * wide)); }
  else { const land = new THREE.RingGeometry(0.01, 60, 96, st.hill ? 150 : 1).rotateX(-Math.PI / 2), lp = land.attributes.position; for (let i = 0; i < lp.count; i++) lp.setY(i, hill(lp.getX(i), lp.getZ(i))); meadow.add(new THREE.Mesh(land, look.ground)); }
  const paint = () => { scene.background = look.sky ? null : new THREE.Color(st.fog); scene.backgroundNode = look.sky; }; paint();
  const sparks = createSparks(); scene.add(sparks.mesh);

  // Fills the meadow. taken: [x, z, radius] of everything that stands in the grass.
  function plant(taken, rnd) {
    const spots = [], G = st.grass, free = (x, z) => taken.every(([a, b, r]) => Math.hypot(x - a, z - b) > r);
    while (spots.length < G.n * 3) { const a = rnd() * Math.PI * 2, r = (G.reach || 19) * rnd() ** 0.6, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!free(x, z)) continue; for (let i = 0; i < G.clump; i++) { const u = x + (rnd() - 0.5) * 0.09, w = z + (rnd() - 0.5) * 0.09; spots.push(u, hill(u, w), w); } }
    const heads = []; for (let i = 0; i < G.blossoms; i++) { const a = rnd() * Math.PI * 2, r = 16 * rnd() ** 0.55, x = Math.cos(a) * r + Math.sin(a * 5) * 0.6, z = Math.sin(a) * r; if (Math.sin(x * 0.9) + Math.cos(z * 0.8 + x * 0.3) > -0.1) heads.push(x, hill(x, z), z); }
    meadow.add(look.grass(spots, 5, { push: pushes }), look.blossoms(heads, 9, 0.1, { push: pushes }), look.mist(SIZE), look.flies(st.flies), look.petals(70));
    // wind one can see
    const strip = (pts, w) => { const k = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = 80, pos = [], uvs = [], idx = []; for (let i = 0; i <= n; i++) { const u = i / n, p = k.getPoint(u), h = w * Math.sin(u * Math.PI); pos.push(p.x, p.y - h, p.z, p.x, p.y + h, p.z); uvs.push(u, 0, u, 1); if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); return g; };
    [[-6, 1.6, 5, 0], [0, 1.2, 7, 0.3], [-3, 6, -5, 0.55], [3, 1.5, 5.5, 0.75], [-8, 2.4, -1, 0.15]].forEach(([x, y, z, ph], i) => { const m = new THREE.Mesh(strip([[0, 0, 0], [1.6, 0.25, 0], [3.0, 0.1, 0], [3.9, 0.35, 0], [3.8, 0.85, 0], [3.35, 0.75, 0], [3.5, 0.4, 0], [4.6, 0.25, 0], [5.8, 0.4, 0]], 0.04), look.curl(ph, 0.16 + i * 0.013)); m.position.set(x, y, z); m.rotation.y = -0.53; meadow.add(m); });
    scene.add(look.beams(9, 17 * wide, -deep, 26 * wide));
  }

  // pointer: a ray in the world, or null. Grass parts where it touches the meadow and the top of the block.
  // things that answer a click. what: an object, or a point in the world; up: how far above it the middle lies
  const targets = [], centre = new THREE.Vector3(), ball = new THREE.Sphere(), near = new THREE.Vector3();
  const tappable = (what, radius, act, up = 0) => targets.push({ what, radius, act, up, count: 0 }), wall = new THREE.Box3(); // wall: the block itself, so that nothing answers through it
  function find(ray) {
    let best = null, far = Infinity; const solid = !wall.isEmpty() && ray.intersectBox(wall, near) ? near.distanceTo(ray.origin) + 1.8 : Infinity;
    for (const t of targets) { if (t.what.isObject3D) { if (!t.what.visible) continue; t.what.getWorldPosition(centre); } else centre.copy(t.what); centre.y += t.up; if (!ray.intersectSphere(ball.set(centre, t.radius), near)) continue; const d = near.distanceTo(ray.origin); if (d < far && d < solid) { far = d; best = t; } }
    return best;
  }
  // the meadow answers too: onGrass(x, y, z) in the world
  function tap(ray, onGrass) { const t = find(ray); if (t) { t.count++; t.act(); } else { plane.constant = -meadow.position.y - 0.3; if (ray.intersectPlane(plane, near)) onGrass?.(near.x, near.y + hill(near.x / SIZE, near.z / SIZE) * SIZE, near.z); } }
  const where = (i, camera) => { const t = targets[i]; if (t.what.isObject3D) { if (!t.what.visible) return null; t.what.getWorldPosition(centre); } else centre.copy(t.what); centre.y += t.up; centre.project(camera); return centre.z < 1 ? [centre.x, centre.y] : null; }; // for tools/event.mjs
  const horizon = new THREE.Vector3(), rel = new THREE.Vector3(), ax = [0, 1, 2].map(() => new THREE.Vector3());
  const hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const touch = (ray, y, u, k, reach) => { plane.constant = -y; if (ray && ray.intersectPlane(plane, hit)) u.value.set(hit.x / k, hit.z / k, reach); else u.value.set(99, 99, 1); };
  function update(t, root, { yaw, zoom, grow, pointer, still, held, camera }) {
    if (look.sky && camera) { // where the end of the meadow lies in the picture; the backdrop stands on it
      camera.matrixWorld.extractBasis(...ax); const k = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom; U.lens.value.set(k * camera.aspect, k);
      horizon.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(st.far * 0.86); horizon.y = meadow.position.y + 1.2; rel.copy(horizon).sub(camera.position); const d = -rel.dot(ax[2]); U.edge.value.set(rel.dot(ax[0]) / d, rel.dot(ax[1]) / d);
    }
    U.time.value = t; U.yaw.value = yaw; U.grow.value = grow; U.ink.value = st.ink / Math.max(zoom, 0.8) ** 0.6;
    if (!held) { const k = still ? 0 : hover; root.position.y += (Math.sin((t / STUDIO.hover.period) * Math.PI * 2) + Math.sin(t * 0.41) * 0.35 * (hover - 1)) * STUDIO.hover.sway * k; root.rotation.set(Math.sin(t * 0.7) * 0.007 * k, 0, Math.cos(t * 0.6) * 0.008 * k); } else root.rotation.set(0, 0, 0);
    lamp.position.copy(root.position); lamp.quaternion.copy(root.quaternion);
    touch(pointer, meadow.position.y + 0.7, pushes[2], SIZE, 1); touch(pointer, 0.2, pushTop[0], 1, 1);
  }
  // everything that moves, once it stands in the scene
  let rig = null;
  const move = (...roots) => { rig = createRig(look, roots); scene.add(rig.group); };
  // after the figures have taken their pose
  function settle(dt) { sparks.update(dt); scene.updateMatrixWorld(); rig?.update(); } // the shadow map is drawn anew in every frame: a shadow that lags behind trembles on whoever moves
  // for menu pictures: only the block, on a clear background
  const alone = (on) => { const extra = scene.children.filter((o) => o.isMesh); [meadow, ...extra].forEach((o) => { o.visible = !on; }); if (on) { scene.background = null; scene.backgroundNode = null; } else paint(); };
  return { wide, middle, pitch: st.pitch ?? 0.46, hill, sparks, tappable, tappables: targets, where, wall, find, tap, scene, sun, look, meadow, pushes, pushTop, plant, update, move, settle, alone };
}

// Draws whichever stage is on, smooth edges included, and fades it in from the page colour.
export function createCelPost(renderer, camera) {
  const view = pass(new THREE.Scene(), camera, { samples: 4 }), show = uniform(0), cut = uniform(0), page = uniform(new THREE.Color(STUDIO.far));
  const out = Fn(() => { const c = view, v = length(uv().sub(0.5).mul(vec2(1.7, 1.75))), k = mix(float(1), float(0.72), smoothstep(0.75, 1.45, v)); return mix(vec4(mix(page, c.rgb.mul(k), show), 1), c, cut); });
  const pipeline = new THREE.RenderPipeline(renderer, out());
  return { show, cut, render(stage) { view.scene = stage.scene; pipeline.render(); } };
}
