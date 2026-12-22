// Draws everything that moves in one go. The figures stay ordinary groups that are turned and shifted as usual; their models are merged,
// every point remembers which group it belongs to, and the graphics card moves it there. Hundreds of parts, a handful of draw calls.
import * as THREE from 'three/webgpu';
import { uniformArray } from 'three/tsl';

const NONE = new THREE.Matrix4().makeScale(0, 0, 0);

// roots: groups whose models move. Call after everything has been put in them. Returns { mesh, update }.
export function createRig(look, roots) {
  const parts = [], kinds = { body: [], outline: [], flame: [], halo: [] };
  for (const root of roots) root.traverse((o) => {
    if (!o.isMesh) return;
    const kind = Object.keys(kinds).find((k) => o.material === look[k]); if (!kind) return;
    let id = parts.indexOf(o.parent); if (id < 0) id = parts.push(o.parent) - 1; // the ink, the flames and the light of a model share its place
    kinds[kind].push({ g: o.geometry, id, cast: o.castShadow }); o.visible = false; o.userData.rigged = true;
  });
  const mats = parts.map(() => new THREE.Matrix4()), places = uniformArray(mats, 'mat4'), group = new THREE.Group(); group.matrixAutoUpdate = false;
  const merge = (list, names, each) => {
    const geo = each ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(), size = (g) => (each ? g.instanceCount : g.attributes.position.count), n = list.reduce((k, { g }) => k + size(g), 0), part = new Float32Array(n);
    for (const name of names) { const a0 = list[0].g.attributes[name], out = new a0.array.constructor(n * a0.itemSize); let at = 0; for (const { g } of list) { out.set(g.attributes[name].array, at); at += g.attributes[name].array.length; } geo.setAttribute(name, new (each ? THREE.InstancedBufferAttribute : THREE.BufferAttribute)(out, a0.itemSize, a0.normalized)); }
    let at = 0; for (const { g, id } of list) { part.fill(id, at, at + size(g)); at += size(g); } geo.setAttribute('part', new (each ? THREE.InstancedBufferAttribute : THREE.BufferAttribute)(part, 1));
    if (each) { geo.setAttribute('position', list[0].g.attributes.position); geo.setIndex(list[0].g.index); geo.instanceCount = n; return geo; }
    const idx = new Uint32Array(list.reduce((k, { g }) => k + g.index.count, 0)); let i = 0, base = 0; for (const { g } of list) { const a = g.index.array; for (let k = 0; k < a.length; k++) idx[i++] = a[k] + base; base += g.attributes.position.count; }
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); return geo;
  };
  const show = (list, kind, cast = false) => { if (!list.length) return; const m = new THREE.Mesh(kind === 'halo' ? merge(list, ['iA', 'iC'], true) : merge(list, ['position', 'normal', 'hull', 'tone']), look.rigged(kind, places)); m.castShadow = cast; m.frustumCulled = false; if (kind === 'halo') m.renderOrder = 7; group.add(m); };
  show(kinds.body.filter((k) => k.cast), 'body', true); show(kinds.body.filter((k) => !k.cast), 'body'); show(kinds.outline, 'outline'); show(kinds.flame, 'flame'); show(kinds.halo, 'halo');
  // which groups decide whether a part can be seen
  const chains = parts.map((o) => { const c = []; for (let p = o; p; p = p.parent) c.push(p); return c; });
  return { group, count: parts.length, update() { for (let i = 0; i < parts.length; i++) mats[i].copy(chains[i].every((o) => o.visible) ? parts[i].matrixWorld : NONE); } };
}
