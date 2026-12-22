import * as THREE from 'three/webgpu';
import { vec3, floor, sin, fract, mix, step, uv, color } from 'three/tsl';
import { U, outline } from './shared.js';
import { S } from './util.js';

// Something liquid that runs over the edge of face 1 (+x) at `z` and bends into the drop. `tones`: four colours, dark to foam.
export function fall({ z, width = 0.78, top, bottom, tones, glow = 0.16 }) {
  const geo = new THREE.PlaneGeometry(width, 1, 8, 24);
  const a = geo.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const s = a.getX(i), v = 0.5 - a.getY(i);
    const y = top + (bottom - top) * v;
    const out = 0.035 + 0.3 * Math.pow(v, 0.45);
    a.setXYZ(i, S + (v === 0 ? 0 : out), y, z - s * (1 + v * 0.25));
  }
  geo.computeVertexNormals();
  const f = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  const t = U.time, cu = floor(uv().x.mul(12)), down = uv().y.oneMinus();
  const speed = fract(sin(cu.mul(12.98)).mul(43758.5));
  const thread = floor(uv().x.mul(60)), fray = fract(sin(thread.mul(78.2)).mul(4375.8)).mul(0.1); // finer strands break up the ends of the streaks
  const s1 = fract(down.mul(1.7).add(down.mul(down).mul(-0.6)).sub(t.mul(speed.mul(0.35).add(0.85))).add(speed.mul(7.3)).add(fray));
  const s2 = fract(down.mul(3.2).sub(t.mul(1.7)).add(speed.mul(3.1)).add(fray));
  let w = mix(color(tones[0]), color(tones[1]), step(0.38, s1));
  w = mix(w, color(tones[2]), step(0.66, s1));
  w = mix(w, color(tones[3]), step(0.86, s1).add(step(0.9, s2)).min(1));
  w = mix(w, color(tones[3]), step(0.93, down.add(sin(cu.mul(2.3).add(t.mul(6))).mul(0.02))));
  f.colorNode = w;
  f.emissiveNode = w.mul(glow);
  // ragged side edges
  const e = uv().x.sub(0.5).abs().mul(2);
  f.maskNode = e.lessThan(sin(down.mul(23).sub(t.mul(7))).mul(0.05).add(0.93));
  f.mrtNode = outline(vec3(0, 0, 1), 0);
  const sheet = new THREE.Mesh(geo, f);
  sheet.receiveShadow = true; sheet.castShadow = true;
  return sheet;
}
