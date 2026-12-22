import * as THREE from 'three/webgpu';
import './style.css';
import { createPost } from './engine/post.js';
import { createCelPost } from './engine/cel/stage.js';
import { U, AIM, SPAN, steadyShadow } from './engine/shared.js';
import { H, clamp, lerp } from './engine/util.js';
import { STUDIO } from './studio.js';
import { WORLDS as REAL } from './worlds/index.js';
import { createMenu } from './menu.js';

const many = import.meta.env.DEV && +new URLSearchParams(location.search).get('many'); // for trying out a long menu
const WORLDS = many ? Array.from({ length: many }, (_, i) => REAL[i % REAL.length]) : REAL;
for (const [name, c] of Object.entries({ page: STUDIO.far, card: STUDIO.floor, line: STUDIO.line })) document.documentElement.style.setProperty(`--${name}`, c);

const VIEW = 17.6;          // world units that must fit the shorter side of the view
const TARGET = new THREE.Vector3(0, -0.75, 0);
const PIXEL = 2;            // size of an art pixel on screen, in CSS pixels: the same in every window and at every zoom
const LINES = 300;          // small screens get smaller ones, so that the picture keeps at least this many

const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: new URLSearchParams(location.search).has('webgl'), powerPreference: 'high-performance' });
await renderer.init();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
const canvas = renderer.domElement;
canvas.setAttribute('role', 'img');
canvas.setAttribute('aria-label', 'A small pixel art world on a floating block. Drag to rotate, scroll to zoom, Escape for the menu.');
document.body.append(canvas);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 90);
// Drawn worlds (those with a `stage`) are seen through a lens, at full resolution and with smooth edges.
const LENS = 22, WIDE = 19.2, eye = new THREE.PerspectiveCamera(LENS, 1, 4, 170), spread = Math.tan((LENS * Math.PI) / 360);

// The sun belongs to the block, not to the viewer: shadows stay put while the model turns.
const START = Math.PI / 4;
const sunDir = new THREE.Vector3(0, 0.9, 0)
  .addScaledVector(new THREE.Vector3(Math.cos(START), 0, -Math.sin(START)), -0.8)
  .addScaledVector(new THREE.Vector3(Math.sin(START), 0, Math.cos(START)), 0.16).normalize();
const sun = new THREE.DirectionalLight('#ffd9a0', 4.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -SPAN / 2, right: SPAN / 2, top: SPAN / 2, bottom: -SPAN / 2, near: 1, far: 50 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
sun.shadow.filterNode = steadyShadow;
sun.target.position.copy(AIM);
sun.position.copy(sun.target.position).addScaledVector(sunDir, 25);
U.sun.value.copy(sunDir);
U.sunRight.value.set(0, 1, 0).cross(sunDir).normalize();
U.sunUp.value.copy(sunDir).cross(U.sunRight.value).normalize();
const rim = new THREE.DirectionalLight();
rim.position.set(-sunDir.x, 0.25, -sunDir.z);
const fill = new THREE.DirectionalLight(); // follows the viewer, casts nothing
const sky = new THREE.HemisphereLight();
// Every world borrows the same lights: their number never changes, so nothing has to be compiled again on the way from one to the next.
const lamps = Array.from({ length: 6 }, () => { const l = new THREE.PointLight('#ffffff', 0, 4, 1.6); scene.add(l); return l; });
const keep = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshLambertNodeMaterial()); // something lit, so that the shadow map exists in the empty studio too
keep.receiveShadow = keep.castShadow = true; keep.frustumCulled = false; keep.position.y = -3;
scene.add(sun, sun.target, rim, fill, sky, keep);

// ------------------------------------------------------------------ view
const FRONT = Math.PI / 4, REST = { tYaw: FRONT, tPitch: 0.56, tZoom: 1 }; // where every world comes to rest, and the menu too
const view = { yaw: FRONT, pitch: 0.56, zoom: 1, tYaw: Math.PI / 4, tPitch: 0.56, tZoom: 1, vYaw: 0, vPitch: 0 };
const limit = { lo: 0.16, hi: 1.25, near: 4, far: 0.65 };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const focus = TARGET.clone(); // what the camera turns around; zooming in moves it to the pointer

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(1, Math.round(innerWidth * dpr)), HH = Math.max(1, Math.round(innerHeight * dpr));
  const drawn = !!world?.stage; canvas.classList.toggle('smooth', drawn);
  const px = drawn ? Math.max(1, Math.min(W, HH) / 1800) : Math.max(1, Math.min(Math.round(PIXEL * dpr), Math.floor(Math.min(W * 1.15, HH) / LINES)));
  // whole art pixels only, each exactly px device pixels wide
  const w = Math.ceil(W / px), h = Math.ceil(HH / px);
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  canvas.style.width = `${(w * px) / dpr}px`;
  canvas.style.height = `${(h * px) / dpr}px`;
  const aspect = w / h, hh = ((drawn ? WIDE * world.stage.wide : VIEW) / 2) * Math.max(1, (drawn ? 0.96 : 1.0) / aspect);
  eye.aspect = aspect; eye.userData.far = hh / spread;
  camera.left = -hh * aspect; camera.right = hh * aspect; camera.top = hh; camera.bottom = -hh;
  view.unit = (hh * 2) / h;
}

const right = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3(), centre = new THREE.Vector3();
function aim() {
  const { yaw, pitch } = view, cp = Math.cos(pitch);
  dir.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
  right.set(Math.cos(yaw), 0, -Math.sin(yaw)); up.crossVectors(dir, right);
  if (world?.stage) { eye.position.copy(focus).addScaledVector(dir, eye.userData.far); eye.lookAt(focus); eye.zoom = view.zoom; eye.updateProjectionMatrix(); eye.updateMatrixWorld(); return; }
  // Floating: the block keeps its place and the studio moves instead, always by whole art pixels. Nothing on the block can shimmer that way.
  const px = view.unit / view.zoom / cp, sway = still || held ? 0 : Math.round((Math.sin((time / STUDIO.hover.period) * Math.PI * 2) * STUDIO.hover.sway) / px) * px;
  U.floor.value = -H - STUDIO.hover.gap - sway;
  centre.copy(focus); centre.y -= sway;
  camera.position.copy(centre).addScaledVector(dir, 40);
  camera.lookAt(centre);
  camera.zoom = view.zoom;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  U.px.value = view.unit / view.zoom;
  fill.position.copy(dir).addScaledVector(right, 0.5);
  fill.intensity = (world?.light.fillPower ?? 1) * (0.95 - 0.45 * (dir.x * sunDir.x + dir.z * sunDir.z)); // more when looking at the shaded sides
}

// The point of the model under the pointer, found against simple stand-in shapes.
const ray = new THREE.Ray(), spot = new THREE.Vector3();
let anchor = null;
function cast(clientX, clientY) {
  const box = canvas.getBoundingClientRect(), x = ((clientX - box.left) / box.width) * 2 - 1, y = 1 - ((clientY - box.top) / box.height) * 2;
  if (world?.stage) { ray.origin.copy(eye.position); ray.direction.set(x, y, 0.5).unproject(eye).sub(eye.position).normalize(); return focus.clone().addScaledVector(right, (x * eye.aspect * eye.userData.far * spread) / view.zoom).addScaledVector(up, (y * eye.userData.far * spread) / view.zoom); }
  const onPlane = centre.clone().addScaledVector(right, (x * camera.right) / view.zoom).addScaledVector(up, (y * camera.top) / view.zoom);
  ray.origin.copy(onPlane).addScaledVector(dir, 40); ray.direction.copy(dir).negate();
  return onPlane;
}
function pick(clientX, clientY) {
  const onPlane = cast(clientX, clientY);
  let best = null, near = Infinity;
  for (const s of world?.solids || []) {
    if (!(s.isBox3 ? ray.intersectBox(s, spot) : ray.intersectSphere(s, spot))) continue;
    const d = spot.distanceTo(ray.origin);
    if (d < near) { near = d; best = spot.clone(); }
  }
  return best || onPlane;
}
function zoomBy(k, x, y) {
  view.tZoom = clamp(view.tZoom * k, limit.far, limit.near);
  if (k > 1) anchor = pick(x, y);
}

// ------------------------------------------------------------------ hand
const fingers = new Map();
let pinch = 0, lastMove = 0;
let press = null; // a short press without moving is a click on something in the world
canvas.addEventListener('pointerdown', (e) => {
  if (e.button || !world) return;
  press = fingers.size ? null : { x: e.clientX, y: e.clientY, at: performance.now() };
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  view.vYaw = view.vPitch = 0; pinch = 0; lastMove = performance.now();
  canvas.classList.add('dragging');
});
const over = { x: 0, y: 0, on: false }; // the hand above the grass
canvas.addEventListener('pointerleave', () => { over.on = false; });
canvas.addEventListener('pointermove', (e) => {
  over.x = e.clientX; over.y = e.clientY; over.on = true;
  const f = fingers.get(e.pointerId);
  if (!f) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y;
  f.x = e.clientX; f.y = e.clientY;
  if (fingers.size === 2) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoomBy(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
    pinch = d;
    return;
  }
  const now = performance.now(), dt = Math.max(now - lastMove, 6) / 1000; lastMove = now;
  const k = 4.2 / Math.min(innerWidth, innerHeight);
  view.tYaw -= dx * k;
  view.tPitch += dy * k * 0.7;
  view.vYaw = clamp(lerp(view.vYaw, (-dx * k) / dt, 0.35), -4.5, 4.5);
  view.vPitch = clamp(lerp(view.vPitch, (dy * k * 0.7) / dt, 0.35), -2, 2);
});
const release = (e) => {
  if (!fingers.delete(e.pointerId)) return;
  pinch = 0;
  if (performance.now() - lastMove > 90) view.vYaw = view.vPitch = 0; // held still before letting go
  if (!fingers.size) canvas.classList.remove('dragging');
};
canvas.addEventListener('pointerup', (e) => { const p = press; press = null; release(e); if (p && world?.tap && !closing && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6 && performance.now() - p.at < 400) { cast(e.clientX, e.clientY); world.tap(ray); } });
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (world) zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 0.036 : 0.0013)), e.clientX, e.clientY); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.repeat) location.hash = '';
  if (!world) return;
  const step = { ArrowLeft: [0.26, 0], ArrowRight: [-0.26, 0], ArrowUp: [0, 0.13], ArrowDown: [0, -0.13] }[e.key];
  if (step) { view.tYaw += step[0]; view.tPitch += step[1]; }
});

// The desktop app: F11 for full screen, and no browser menu.
const win = window.__TAURI__?.window.getCurrentWindow();
if (win) {
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', async (e) => {
    if (e.key === 'F11') { e.preventDefault(); win.setFullscreen(!(await win.isFullscreen())); }
  });
}

function steer(dt, grow) {
  if (!fingers.size) {
    view.tYaw += view.vYaw * dt; view.tPitch += view.vPitch * dt;
    const drag = Math.exp(-dt * 3.2);
    view.vYaw *= drag; view.vPitch *= drag;
    view.tPitch = lerp(view.tPitch, clamp(view.tPitch, limit.lo, limit.hi), 1 - Math.exp(-dt * 9));
  } else view.tPitch = clamp(view.tPitch, limit.lo - 0.08, limit.hi + 0.08);
  const ease = 1 - Math.exp(-dt * (grow < 3 && !fingers.size ? 1.9 : 15));
  view.yaw += (view.tYaw - view.yaw) * ease;
  view.pitch += (view.tPitch - view.pitch) * ease;
  const was = Math.max(view.zoom, 1);
  view.zoom += (view.tZoom - view.zoom) * (1 - Math.exp(-dt * (grow < 3 ? 2.2 : 10)));
  const now = Math.max(view.zoom, 1);
  if (now > was && anchor) focus.sub(anchor).multiplyScalar(was / now).add(anchor);           // the anchor keeps its place on screen
  else if (now < was) focus.sub(TARGET).multiplyScalar((now - 1) / (was - 1)).add(TARGET);   // back to the middle on the way out
}

// ------------------------------------------------------------------ worlds
const spring = (t) => (t <= 0 ? 0.0001 : t >= 1.6 ? 1 : 1 - Math.exp(-5.2 * t) * Math.cos(9.5 * t));
function grow(t) {
  world.grow({
    block(o) { const c = spring(t / 1.1); o.scale.set(lerp(0.4, 1, c), Math.max(c, 0.001), lerp(0.4, 1, c)); o.position.y = -H * (1 - c); },
    sprout(o, delay) { const s = spring(t - delay); o.visible = t > delay; o.scale.set(lerp(0.6, 1, s), Math.max(s, 0.001), lerp(0.6, 1, s)); },
    after(o, delay) { o.visible = t > delay; },
  });
}

let started = 0, last = 0, time = 0, post = null, stage = 0, held = false;
let world = null, id = '', warm = 0, closing = 0; // `warm`: frames left that only compile shaders; `closing`: 1..0 while a block shrinks away
let settled = false, shadowAge = 0;
const built = new Map(); // the last few worlds stay in memory

// Everything that never moves is left alone from here on, in the shadow map too.
function settle(on) {
  settled = on;
  sun.shadow.autoUpdate = !on; sun.shadow.needsUpdate = true;
  const walk = (o) => { if (world.moving.includes(o)) return; o.updateMatrix(); o.matrixAutoUpdate = !on; o.children.forEach(walk); };
  world.root.children.forEach(walk);
}

function forget(w) {
  w.root.traverse((o) => { o.geometry?.dispose(); });
}

function light(world) {
  const L = world.light;
  sun.color.set(L.key); sun.intensity = L.power;
  rim.color.set(L.rim); rim.intensity = L.rimPower;
  fill.color.set(L.fill);
  sky.color.set(L.sky); sky.groundColor.set(L.earth); sky.intensity = L.skyPower;
  U.rayDim.value.set(L.rays[0]); U.rayLit.value.set(L.rays[1]); U.pool.value.set(...L.pool);
  lamps.forEach((l, i) => { const [c, power, reach, at] = world.lamps[i] || ['#ffffff', 0, 1, [0, 0, 0]]; l.color.set(c); l.distance = reach; l.position.set(...at); l.userData.base = power; });
}

async function enter(next, kept = null) {
  const meta = WORLDS.find((w) => w.id === next);
  id = next;
  menu.hide(); document.title = meta.name;
  const make = built.has(next) ? null : await meta.load();
  if (id !== next) return; // changed their mind meanwhile
  if (world) drop();
  world = built.get(next) || make();
  built.delete(next); built.set(next, world);
  if (built.size > 3) { const [old, w] = built.entries().next().value; built.delete(old); forget(w); }

  TARGET.y = world.stage ? world.stage.middle : -0.75; resize();
  if (world.light) light(world);
  if (!world.stage) scene.add(world.root);
  world.root.scale.setScalar(1); world.root.position.y = 0;
  settle(false);
  // all of it once behind a veil, then from the beginning
  warm = 3; U.veil.value = 1; stage = 20;
  Object.assign(view, REST, { yaw: FRONT - 1.9, pitch: 0.95, zoom: 0.72, vYaw: 0, vPitch: 0 });
  if (world.stage) { view.tPitch = world.stage.pitch; view.pitch = 0.8; }
  focus.copy(TARGET); anchor = null;
  if (kept) { Object.assign(view, { yaw: kept.yaw, tYaw: kept.yaw, pitch: kept.pitch, tPitch: kept.pitch, zoom: kept.zoom, tZoom: kept.zoom }); focus.fromArray(kept.focus); }
  begin = kept || still ? 20 : 0;
  if (still && !kept) Object.assign(view, { yaw: view.tYaw, pitch: view.tPitch, zoom: view.tZoom });
}
let begin = 0;
function drop() {
  if (!world.stage) scene.remove(world.root);
  lamps.forEach((l) => { l.intensity = 0; });
  world = null; closing = 0; resize();
  Object.assign(view, REST, { yaw: FRONT, vYaw: 0, vPitch: 0 });
}
function leave() {
  canvas.classList.remove('hot');
  const from = id;
  id = '';
  menu.show(from); document.title = TITLE;
  fingers.clear(); canvas.classList.remove('dragging');
  if (!world) return;
  settle(false); closing = still ? 0.001 : 1;
}

resize();
const menu = createMenu(document.getElementById('menu'), WORLDS, PIXEL), TITLE = document.title;
function route(kept = null) {
  const to = location.hash.slice(1);
  if (WORLDS.some((w) => w.id === to)) { if (to !== id) enter(to, kept); } else if (id || !menu.open) leave();
}
addEventListener('hashchange', () => route());

// A reload keeps the world and the view and skips the intro, so changes show up in place.
const KEEP = 'pixel-worlds-view';
addEventListener('pagehide', () => sessionStorage.setItem(KEEP, JSON.stringify(world ? { id, yaw: view.tYaw, pitch: view.tPitch, zoom: view.zoom, focus: focus.toArray() } : null)));
let kept = null;
if (performance.getEntriesByType('navigation')[0]?.type === 'reload') { try { kept = JSON.parse(sessionStorage.getItem(KEEP)); } catch { /* nothing kept */ } }
route(kept && kept.id === location.hash.slice(1) ? kept : null);

function frame(now) {
  const dt = Math.min((now - (last || now)) / 1000, 0.05);
  last = now;
  started++;
  time += dt;
  if (world && !warm) stage += dt;
  U.time.value = time + 40; U.grow.value = stage;
  const lit = world && !warm && !closing ? 1 : 0, was = U.show.value;
  U.show.value = Math.abs(lit - was) < 0.004 ? lit : was + (lit - was) * (1 - Math.exp(-dt * (lit ? 2.2 : 9)));
  if (world) {
    if (!warm) steer(dt, stage);
    if (closing) {
      closing = Math.max(0, closing - dt * 2.4);
      const k = closing * closing * (3 - 2 * closing);
      world.root.scale.setScalar(Math.max(k, 0.001)); world.root.position.y = -1.6 * (1 - k);
      if (!closing) drop();
    } else if (stage < 6) grow(stage);
    else if (!settled && !warm) { grow(20); settle(true); }
  }
  aim();
  if (world) {
    // The sun and the plants hold still in the shadow map; only what moves needs it, and 20 updates a second do for that.
    shadowAge += dt;
    if (settled && shadowAge > 0.05) { sun.shadow.needsUpdate = true; shadowAge = 0; }
    if (world.stage && !closing) world.root.position.y = 0;
    if (over.on && world.stage) cast(over.x, over.y);
    world.update(time + 40, dt, stage, { yaw: view.yaw, zoom: view.zoom, grow: stage, pointer: over.on ? ray : null, still, held, camera: eye });
    if (world.tap) canvas.classList.toggle('hot', over.on && !fingers.size && !!world.stage.find(ray));
    lamps.forEach((l, i) => { l.intensity = l.userData.base * clamp((stage - 2.2) / 0.8) * (closing || 1) * (1 + Math.sin(time * 7 + i * 2) * 0.035 + Math.sin(time * 2.3 + i) * 0.06); });
  }
  if (world?.stage) { (celPost ||= createCelPost(renderer, eye)).show.value = warm ? 0 : U.show.value; celPost.render(world.stage); }
  else if (!post) { renderer.render(scene, camera); post = createPost(renderer, scene, camera, sun); resting = 0; } // the shadow map exists after one plain render
  // nothing to draw behind the menu
  if (!world?.stage && (world || U.show.value > 0 || resting < 4)) { post.render(); resting = world || U.show.value > 0 ? 0 : resting + 1; }
  if (warm && !--warm) { U.veil.value = 0; stage = begin; if (begin < 6) grow(begin); }
  if (started === 4) canvas.classList.add('ready');
}
let resting = 0, celPost = null;
addEventListener('resize', () => { resize(); resting = 0; });
renderer.setAnimationLoop(frame);

if (import.meta.env.DEV) window.__garden = {
  frame, focus, pick, renderer, scene, get camera() { return world?.stage ? eye : camera; }, view, U, WORLDS, get world() { return world; }, get ready() { return !!world && !warm; },
  hold: (on) => { held = on; }, // stops the floating, for measuring
  look: (yaw, pitch, zoom, x, y, z) => { Object.assign(view, { yaw, pitch, zoom, tYaw: yaw, tPitch: pitch, tZoom: zoom, vYaw: 0, vPitch: 0 }); focus.set(x, y, z); },
  // one menu picture: the block from `yaw`, on a clear background. Time stands still, so that a sheet of them turns smoothly.
  cover({ w, h, unit, middle, pitch, yaw }, cut) {
    renderer.setAnimationLoop(null); held = true;
    if (world.stage) {
      const { stage: s } = world; renderer.setSize(w, h, false); eye.aspect = w / h; eye.userData.far = (h * unit * s.wide) / 2 / spread; Object.assign(view, { yaw, pitch, zoom: 1 }); focus.set(0, middle + (s.middle + 0.75) * 0.8, 0); aim();
      s.alone(true); celPost.show.value = 1; celPost.cut.value = 1; world.update(time + 40, 0, 20, { yaw, zoom: 1, grow: 20, pointer: null, still, held, camera: eye }); renderer._nodes.nodeFrame.update(); celPost.render(s); return canvas;
    } U.cut.value = cut; U.show.value = 1;
    renderer.setSize(w, h, false); camera.left = (-w * unit) / 2; camera.right = (w * unit) / 2; camera.top = (h * unit) / 2; camera.bottom = (-h * unit) / 2; view.unit = unit;
    Object.assign(view, { yaw, pitch, zoom: 1 }); focus.set(0, middle, 0); world.air.visible = false; // sparks are mere noise at this size
    aim(); renderer._nodes.nodeFrame.update(); post.render();
    return canvas;
  },
  skip: () => { stage = 20; U.show.value = 1; Object.assign(view, { yaw: view.tYaw, pitch: view.tPitch, zoom: view.tZoom }); },
};
