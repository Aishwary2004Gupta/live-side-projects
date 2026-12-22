import * as THREE from 'three/webgpu';
import {
  Fn, Loop, If, pass, mrt, output, normalView, vec2, vec3, vec4, float, uv, uniform, texture, lightShadowMatrix, color,
  mix, step, smoothstep, clamp, min, max, abs, dot, exp, floor, length, sin, cos, luminance, sqrt,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { U, bayer, across, along, open, gaps, spot, haze } from './shared.js';
import { S } from './util.js';
import { STUDIO } from '../studio.js';

const TILE = S * 2 / STUDIO.tiles;

const STEPS = 20; // samples along a view ray through the light
const REACH = 9.5; // radius of the light

const inside = (edge0, edge1, x) => smoothstep(edge0, edge1, x).oneMinus();

// Everything after the scene pass: pixel outlines, the studio floor, light shafts, bloom and grading.
export function createPost(renderer, scene, camera, sun) {
  const cam = { pos: uniform(new THREE.Vector3()), right: uniform(new THREE.Vector3()), up: uniform(new THREE.Vector3()), fwd: uniform(new THREE.Vector3()), half: uniform(new THREE.Vector2()), size: uniform(new THREE.Vector2()) };
  const near = camera.near, range = camera.far - camera.near;

  const scenePass = pass(scene, camera, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  scenePass.setMRT(mrt({ output, normal: vec4(normalView, 1) }));
  const tColor = scenePass.getTextureNode('output');
  const tNormal = scenePass.getTextureNode('normal');
  const tDepth = scenePass.getTextureNode('depth');
  const glow = bloom(tColor, 0.2, 0.2, 1.1);

  const shadowTex = texture(sun.shadow.map.depthTexture);
  const lit = (p) => {
    const q = lightShadowMatrix(sun).mul(vec4(p, 1)).toVar();
    const c = vec3(q.x, q.y.oneMinus(), q.z.sub(0.002)).toVar();
    const inside = step(abs(c.x.sub(0.5)), 0.499).mul(step(abs(c.y.sub(0.5)), 0.499)).mul(step(c.z, 1));
    return mix(float(1), shadowTex.sample(c.xy).compare(c.z).r, inside);
  };

  const main = Fn(() => {
    const at = uv();
    const px = vec2(1).div(cam.size);
    const base = tColor.sample(at).toVar();
    const nrm = tNormal.sample(at).toVar();
    const depth = tDepth.sample(at).r.toVar();
    const isBg = max(step(0.9999, depth), U.veil);
    const alpha = float(1).toVar();
    const dist = depth.mul(range).add(near);
    const dither = bayer().toVar();

    // the camera is orthographic: one direction, one origin per pixel
    const ndc = vec2(at.x.mul(2).sub(1), at.y.mul(-2).add(1)).toVar();
    const origin = cam.pos.add(cam.right.mul(ndc.x.mul(cam.half.x))).add(cam.up.mul(ndc.y.mul(cam.half.y))).toVar();

    const c = vec3(0).toVar(), reach = dist.toVar(); // colour, and how far this pixel's view ray gets

    If(isBg.lessThan(0.5), () => {
      // --- outlines: dark where the silhouette breaks, light along convex edges
      const slope = U.px.mul(2.2).div(max(nrm.z, 0.12));
      const dark = float(0).toVar(), light = float(0).toVar(), around = vec3(0).toVar();
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const o = at.add(vec2(ox, oy).mul(px));
        const dd = tDepth.sample(o).r.sub(depth).mul(range);
        const n2 = tNormal.sample(o);
        around.addAssign(mix(min(tColor.sample(o).rgb, 1.2), min(base.rgb, 1.2), step(0.9999, tDepth.sample(o).r)).mul(0.25));
        dark.assign(max(dark, step(slope.add(0.2), dd)));
        const turn = float(1).sub(dot(nrm.xyz, n2.xyz));
        const bias = step(0.01, dot(nrm.xyz.sub(n2.xyz), vec3(-0.4, 1, 0.55)));
        light.assign(max(light, step(0.22, turn).mul(bias).mul(step(abs(dd), slope.add(0.12))).mul(step(0.9, n2.w))));
      }
      // --- ambient occlusion: a fixed ring of taps, so nothing crawls or needs blurring
      const occ = float(0).toVar();
      for (let i = 0; i < 12; i++) {
        const r = i % 2 ? 0.62 : 0.24, a = i * 0.5236 + 0.2, dx = Math.cos(a) * r, dy = Math.sin(a) * r;
        const o = at.add(vec2(dx, -dy).div(cam.half.mul(2)));
        const dz = depth.sub(tDepth.sample(o).r).mul(range).toVar();
        const v = vec3(dx, dy, dz);
        occ.addAssign(max(dot(nrm.xyz, v).div(length(v)).sub(0.16), 0).mul(smoothstep(r * 3.2, r * 1.2, abs(dz))));
      }
      const ao = clamp(occ.mul(0.32), 0, 0.66).mul(mix(float(0.4), float(1), step(0.05, nrm.w))).mul(smoothstep(1.5, 0.9, max(base.r, base.g)));

      const strong = step(0.9, nrm.w);
      c.assign(base.rgb);
      c.assign(max(c.add(min(c, 1.2).sub(around).mul(0.38)), c.mul(0.55))); // sharpen, without crushing single pixels to black
      c.mulAssign(mix(vec3(1), vec3(0.2, 0.16, 0.36), ao));
      c.assign(mix(c, c.mul(vec3(0.26, 0.2, 0.36)), dark.mul(nrm.w)));
      c.mulAssign(light.mul(dark.oneMinus()).mul(strong).mul(0.42).add(1));
    }).Else(() => {
      // --- studio: one endless grey floor. Its hairline tiles line up with the edges of the block and turn with it.
      const F = cam.fwd, tilt = F.y.negate();
      reach.assign(origin.y.sub(U.floor).div(tilt));
      const p = origin.add(F.mul(reach)).toVar();
      // how far x and z move along the floor from one art pixel to the next: keeps lines one pixel wide at any angle
      const slide = cam.up.y.div(tilt);
      const stepX = max(abs(cam.right.x), abs(cam.up.x.add(F.x.mul(slide)))).mul(U.px).div(TILE);
      const stepZ = max(abs(cam.right.z), abs(cam.up.z.add(F.z.mul(slide)))).mul(U.px).div(TILE);
      const rule = (v, w) => { const g = v.add(S).div(TILE).toVar(); return step(abs(g.sub(floor(g.add(0.5)))), w.mul(0.5)).mul(inside(0.16, 0.4, w)); };
      const line = max(rule(p.x, stepX), rule(p.z, stepZ));

      // the block's soft shadow, and the light that gets past it
      const hit = float(0).toVar();
      for (let i = 0; i < 20; i++) {
        const k = i * 2.39996, r = Math.sqrt((i + 0.5) / 20) * 0.95;
        hit.addAssign(lit(p.add(vec3(Math.cos(k) * r, 0, Math.sin(k) * r))).mul(1 / 20));
      }
      const q = open(across(p), along(p)).toVar();
      const key = hit.mul(U.show).mul(spot(q)).mul(gaps(q).mul(0.85).add(0.15));
      const away = dot(p.xz, p.xz);
      const beside = abs(p.xz).sub(S - 0.5), edge = length(max(beside, 0)).add(min(max(beside.x, beside.y), 0));
      const contact = smoothstep(2.4, -0.7, edge).mul(0.68).mul(U.show).oneMinus(); // straight below the floating block
      c.assign(mix(color(STUDIO.far), color(STUDIO.floor), exp(away.div(-190))));
      c.assign(mix(c, color(STUDIO.line), line.mul(exp(away.div(-420))).mul(STUDIO.lineStrength)));
      c.mulAssign(U.pool.mul(key).add(1).mul(contact));
      c.addAssign(base.rgb.mul(U.veil.oneMinus()));
      alpha.assign(contact.oneMinus().mul(inside(0.72, 1, abs(ndc.x))).mul(inside(0.8, 1, abs(ndc.y)))); // the shadow by itself, for menu pictures
    });

    // --- rays: walk each view ray through the light and add up what the gaps let in, what the garden shades, and the haze it meets
    const o2 = across(origin).toVar(), f2 = vec2(dot(cam.fwd, U.sunRight), dot(cam.fwd, U.sunUp)).toVar();
    const ff = max(dot(f2, f2), 0.02).toVar();
    const mid = dot(o2, f2).div(ff).negate().toVar(), off = length(o2.add(f2.mul(mid)));
    const air = float(0).toVar();
    If(off.lessThan(REACH).and(U.show.greaterThan(0.001)), () => {
      const half = min(sqrt(float(REACH * REACH).sub(off.mul(off))).div(sqrt(ff)), 13).toVar();
      const from = mid.sub(half).toVar(), leg = max(min(mid.add(half), reach).sub(from), 0).div(STEPS).toVar();
      Loop(STEPS, ({ i }) => {
        const p = origin.add(cam.fwd.mul(from.add(leg.mul(float(i).add(0.5))))).toVar();
        const h = along(p).toVar(), q = open(across(p), h).toVar();
        const turn = float(i).mul(2.39996); // each sample looks a little to another side, which softens the shadows in the air
        const thick = inside(6, 32, h).mul(smoothstep(U.floor.sub(0.5), U.floor.add(2.5), p.y).mul(0.65).add(0.35)); // thins out towards the lamp and near the floor
        air.addAssign(gaps(q).mul(spot(q)).mul(thick).mul(haze(p)).mul(lit(p.add(vec3(cos(turn), 0, sin(turn)).mul(0.22)))));
      });
      air.mulAssign(leg);
    });
    const ray = float(1).sub(exp(air.mul(-0.24))).toVar(); // bright rays level off instead of burning out
    c.addAssign(mix(vec3(U.rayDim), vec3(U.rayLit), ray).mul(ray).mul(mix(float(0.2), float(0.3), isBg)).mul(U.show).mul(step(U.cut, 0.5)));

    c.addAssign(glow.rgb.mul(U.veil.oneMinus()));

    // --- grade: soft shoulder, a touch of saturation, vignette, then a fine ordered dither
    c.assign(c.mul(1.13).div(c.mul(0.13).add(1)).mul(1.06));
    c.assign(max(mix(vec3(luminance(c)), c, 1.1), 0));
    const v = length(ndc.mul(vec2(0.82, 0.9)));
    c.mulAssign(mix(float(1), float(STUDIO.vignette), smoothstep(0.7, 1.5, v).mul(step(U.cut, 0.5))));
    If(U.cut.greaterThan(0.5), () => {
      const only = step(1.5, U.cut); // 1: the shadow, 0: the block
      alpha.assign(mix(isBg.oneMinus(), alpha.mul(isBg), only));
      c.mulAssign(alpha.mul(only.oneMinus()));
    }).Else(() => { alpha.assign(1); });
    return vec4(c.add(dither.sub(0.5).mul(0.0012)).mul(step(0.001, alpha)), alpha);
  });

  const pipeline = new THREE.RenderPipeline(renderer, main());
  return {
    pipeline,
    render() {
      const e = camera.matrixWorld.elements;
      cam.right.value.set(e[0], e[1], e[2]); cam.up.value.set(e[4], e[5], e[6]); cam.fwd.value.set(-e[8], -e[9], -e[10]);
      cam.pos.value.setFromMatrixPosition(camera.matrixWorld);
      cam.half.value.set((camera.right - camera.left) / 2 / camera.zoom, (camera.top - camera.bottom) / 2 / camera.zoom);
      renderer.getDrawingBufferSize(cam.size.value);
      if (sun.shadow.map) shadowTex.value = sun.shadow.map.depthTexture;
      pipeline.render();
    },
  };
}
