import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHUNK_LEN, mulberry32, surfaceHeight, creekX } from './terrain.js';
import { detectQuality } from './postfx.js';

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _e = new THREE.Euler(), _c = new THREE.Color();

function part(geo, color, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (matrix) g.applyMatrix4(matrix);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

const at = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(sx, sy, sz));

function merged(parts) {
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, at(x, y, z));

function fir(snowy) {
  return merged([
    part(new THREE.CylinderGeometry(0.09, 0.12, 0.3, 6), '#5b4029', at(0, 0.15, 0)),
    part(new THREE.ConeGeometry(1, 0.46, 7), snowy ? '#2f5a3a' : '#2b5430', at(0, 0.36, 0)),
    part(new THREE.ConeGeometry(0.76, 0.42, 7), snowy ? '#7f9c8c' : '#315d36', at(0, 0.58, 0, 1, 1, 1, 0.45)),
    part(new THREE.ConeGeometry(0.5, 0.38, 7), snowy ? '#eef3f8' : '#3a6a3e', at(0, 0.8, 0, 1, 1, 1, 0.9)),
  ]);
}

function grassTuft() {
  const blades = [0, 2.1, 4.2].map((a, k) => {
    const g = new THREE.BufferGeometry();
    const lean = 0.1 + k * 0.05;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.08, 0, 0, 0.08, 0, 0, 0.03, 1, lean], 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([
      ...new THREE.Color('#4f7a33').toArray(), ...new THREE.Color('#4f7a33').toArray(), ...new THREE.Color('#c6da84').toArray(),
    ], 3));
    g.applyMatrix4(at(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08, 1, 1, 1, a));
    return g;
  });
  return merged(blades);
}

function chalet() {
  const roof = new THREE.ExtrudeGeometry(new THREE.Shape([
    new THREE.Vector2(-3.2, 0), new THREE.Vector2(3.2, 0), new THREE.Vector2(0, 2),
  ]), { depth: 7.4, bevelEnabled: false }).translate(0, 0, -3.7).rotateY(Math.PI / 2);
  return merged([
    box(6.4, 6, 5.2, '#9b948a', 0, -2, 0),
    box(6, 2.8, 4.8, '#7b4b2a', 0, 2.4, 0),
    part(roof, '#4a2c1e', at(0, 3.8, 0)),
    box(0.95, 0.95, 0.1, '#f1ece2', -1.6, 2.6, 2.42),
    box(0.95, 0.95, 0.1, '#f1ece2', 1.6, 2.6, 2.42),
    box(0.72, 0.72, 0.12, '#26303a', -1.6, 2.6, 2.44),
    box(0.72, 0.72, 0.12, '#26303a', 1.6, 2.6, 2.44),
    box(1.1, 0.22, 0.3, '#c8323a', -1.6, 2.02, 2.5),
    box(1.1, 0.22, 0.3, '#c8323a', 1.6, 2.02, 2.5),
    box(0.95, 1.7, 0.1, '#4a2e1a', 0, 1.85, 2.42),
    box(6.6, 0.14, 1, '#6a3f22', 0, 3.55, 2.85),
    box(6.6, 0.5, 0.08, '#6a3f22', 0, 3.85, 3.32),
    box(0.55, 1.3, 0.55, '#8a8279', 1.9, 5.1, -0.9),
  ]);
}

function cow() {
  return merged([
    box(1.6, 0.8, 0.72, '#7a5638', 0, 1, 0),
    box(1.05, 0.28, 0.74, '#eee4d4', -0.05, 0.72, 0),
    box(0.45, 0.45, 0.42, '#684830', 0.98, 1.24, 0),
    box(0.2, 0.26, 0.34, '#e8d8c3', 1.24, 1.13, 0),
    box(0.06, 0.2, 0.06, '#eee6d6', 0.95, 1.55, 0.17),
    box(0.06, 0.2, 0.06, '#eee6d6', 0.95, 1.55, -0.17),
    box(0.16, 0.62, 0.16, '#55392a', 0.6, 0.31, 0.22),
    box(0.16, 0.62, 0.16, '#55392a', 0.6, 0.31, -0.22),
    box(0.16, 0.62, 0.16, '#55392a', -0.6, 0.31, 0.22),
    box(0.16, 0.62, 0.16, '#55392a', -0.6, 0.31, -0.22),
    box(0.07, 0.6, 0.07, '#55392a', -0.84, 0.92, 0),
    box(0.14, 0.14, 0.14, '#d8b040', 0.92, 0.92, 0),
  ]);
}

function cloud() {
  return merged([[0, 0, 0, 1], [0.95, -0.1, 0.25, 0.72], [-0.9, -0.05, -0.15, 0.7], [0.35, 0.42, -0.25, 0.66], [-0.35, 0.32, 0.38, 0.58]]
    .map(([x, y, z, r]) => part(new THREE.IcosahedronGeometry(r, 1), y < 0 ? '#e6edf5' : '#ffffff', at(x, y, z, 1, 0.78, 1))));
}

const GEO = {
  fir: fir(false),
  snowFir: fir(true),
  broadleaf: merged([
    part(new THREE.CylinderGeometry(0.08, 0.11, 0.45, 6), '#6b4a2e', at(0, 0.22, 0)),
    part(new THREE.IcosahedronGeometry(0.55, 0), '#4f7d34', at(0, 0.66, 0, 1, 0.82, 1)),
    part(new THREE.IcosahedronGeometry(0.36, 0), '#5f8f3c', at(0.28, 0.82, 0.1)),
  ]),
  rock: new THREE.IcosahedronGeometry(1, 0),
  grass: grassTuft(),
  flower: new THREE.OctahedronGeometry(0.3, 0).translate(0, 0.4, 0),
  chalet: chalet(),
  cow: cow(),
  cloud: cloud(),
};

const MAT = {
  veg: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }),
  rock: new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1 }),
  grass: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }),
  flower: new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.08 }),
  build: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }),
  cloud: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#a9bcd4', emissiveIntensity: 0.32 }),
  water: new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.15, metalness: 0.25, emissive: '#0a3140', emissiveIntensity: 0.6,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }),
  splash: new THREE.MeshLambertMaterial({ color: '#f4fcff', emissive: '#a9dcec', emissiveIntensity: 0.5, flatShading: true }),
};

const TIME = { value: 0 };
const tick = () => { TIME.value = (performance.now() / 1000) % 3600; };
const NOISE_GLSL = `
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

MAT.water.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = TIME;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
attribute vec3 flow;
uniform float uTime;
varying vec3 vFlow;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vFlow = flow;
float bank = 1.0 - flow.y * flow.y;
transformed.y += bank * (0.06 * sin(flow.x * 0.5 - uTime * 2.4 + flow.y * 1.6) + 0.035 * sin(flow.x * 0.85 + uTime * 1.7 - flow.y * 2.2))
  + flow.z * 0.05 * sin(uTime * 9.0 + flow.x * 2.1 + flow.y * 3.0);`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform float uTime;
varying vec3 vFlow;
${NOISE_GLSL}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
float run = vFlow.x - uTime * 3.4;
float wob = sin(vFlow.x * 0.09) * 0.7;
float streak = smoothstep(0.7, 0.9, wNoise(vec2(vFlow.y * 3.2 + wob, run * 0.2)));
float ripple = smoothstep(0.78, 0.95, wNoise(vec2(vFlow.y * 7.0 - wob, run * 0.55 + 11.0)));
float chop = smoothstep(0.42, 0.7, wNoise(vec2(vFlow.y * 6.0, run * 1.1 - uTime * 0.8)));
float edge = smoothstep(0.8, 1.0, abs(vFlow.y) + 0.08 * sin(vFlow.x * 0.8 - uTime * 2.2));
float foam = clamp(max(edge * 0.8, max(streak * 0.7, max(ripple * 0.45, vFlow.z * chop))), 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.98, 1.0), foam * 0.9);`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor *= 1.0 - foam;
roughnessFactor = mix(roughnessFactor, 0.7, foam);`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(0.32, 0.38, 0.4) * foam;`)
    .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
{
  float rr = vFlow.x - uTime * 3.4;
  vec2 tilt = vec2(wNoise(vec2(vFlow.y * 4.0, rr * 0.5)), wNoise(vec2(vFlow.y * 4.0 + 7.0, rr * 0.5 + 3.0))) - 0.5;
  normal = normalize(normal + (viewMatrix * vec4(tilt.x * 0.45, 0.0, tilt.y * 0.45, 0.0)).xyz);
}`);
};

MAT.splash.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = TIME;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
attribute vec4 splash;
uniform float uTime;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
float u = fract(uTime / splash.y + splash.x);
float life = smoothstep(0.0, 0.1, u) * (1.0 - u);
transformed *= life * 1.7;
transformed += vec3(splash.w * u, splash.z * 4.0 * u * (1.0 - u), -1.2 * u);`);
};

const SPLASH_GEO = new THREE.IcosahedronGeometry(0.11, 0);
let lowQuality = null;
const isLow = () => (lowQuality ??= detectQuality() === 'low');

const GRASS_TONES = ['#79a043', '#8aab4b', '#6a9638', '#a8b65c'].map((h) => new THREE.Color(h));
const FLOWER_TONES = ['#ffffff', '#ffd23f', '#c86bfa', '#ff5a6e', '#5aa0ff'].map((h) => new THREE.Color(h));
const ROCK_TONES = ['#8f877d', '#7d766e', '#9a8c7a', '#6f6a64'].map((h) => new THREE.Color(h));
const FOAM = new THREE.Color('#d2f1f6'), SHALLOW = new THREE.Color('#47aecd'), DEEP = new THREE.Color('#2a86ad');

function instanced(group, owned, geo, mat, items) {
  if (!items.length) return;
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((t, i) => {
    _q.setFromEuler(_e.set(t.rx || 0, t.ry || 0, t.rz || 0));
    _m.compose(_p.set(t.x, t.y, t.z), _q, _s.set(t.sx, t.sy ?? t.sx, t.sz ?? t.sx));
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, t.color || _c.setRGB(1, 1, 1));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = mat === MAT.veg || mat === MAT.rock || mat === MAT.build;
  mesh.receiveShadow = mat !== MAT.cloud;
  group.add(mesh);
  owned.push(mesh);
}

function creekTone(t) {
  return t < 0.7 ? _c.copy(DEEP).lerp(SHALLOW, t / 0.7) : _c.copy(SHALLOW).lerp(FOAM, (t - 0.7) / 0.3);
}

function creek(terrain, zTop, seed) {
  const r = mulberry32(Math.round(-zTop) * 31 + seed * 977 + 13);
  const steps = 96, cols = 9;
  const riffles = [];
  const nRiffles = 2 + Math.floor(r() * 4);
  for (let k = 0; k < nRiffles; k++) riffles.push({ z: zTop - (0.05 + r() * 0.9) * CHUNK_LEN, len: 4 + r() * 7, f: (r() * 2 - 1) * 0.5 });
  const pos = [], col = [], flow = [], idx = [];
  for (let k = 0; k <= steps; k++) {
    const z = zTop - (k / steps) * CHUNK_LEN;
    const cx = creekX(terrain, z);
    const w = 2.1 + 0.9 * Math.sin(z * 0.05 + seed);
    const rif = riffles.reduce((m, q) => Math.max(m, 1 - Math.abs(z - q.z) / q.len), 0);
    for (let j = 0; j < cols; j++) {
      const f = (j / (cols - 1)) * 2 - 1;
      const x = cx + f * w;
      pos.push(x, surfaceHeight(terrain, x, z) + 0.32, z);
      const c = creekTone(Math.abs(f));
      col.push(c.r, c.g, c.b);
      flow.push(-z, f, Math.max(0, rif) * (1 - Math.abs(f) * 0.5));
    }
  }
  for (let k = 0; k < steps; k++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = k * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const water = new THREE.Mesh(g, MAT.water);
  water.onBeforeRender = tick;
  return { water, splashes: isLow() ? null : splashes(terrain, riffles, seed, r) };
}

function splashes(terrain, riffles, seed, r) {
  const drops = [];
  for (const q of riffles) {
    const spots = 1 + Math.floor(r() * 3);
    for (let s = 0; s < spots; s++) {
      const z = q.z + (r() * 2 - 1) * q.len * 0.6;
      const w = 2.1 + 0.9 * Math.sin(z * 0.05 + seed);
      const x = creekX(terrain, z) + (q.f + (r() * 2 - 1) * 0.3) * w;
      const y = surfaceHeight(terrain, x, z) + 0.36;
      const n = 6 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) {
        drops.push({ x, y, z, ry: r() * 6.28, sx: 0.7 + r() * 0.6, a: [r(), 0.6 + r() * 0.7, 0.3 + r() * 0.7, 0.3 + r() * 1.0] });
      }
    }
  }
  if (!drops.length) return null;
  const geo = SPLASH_GEO.clone();
  const attr = new Float32Array(drops.length * 4);
  drops.forEach((d, i) => attr.set(d.a, i * 4));
  geo.setAttribute('splash', new THREE.InstancedBufferAttribute(attr, 4));
  const mesh = new THREE.InstancedMesh(geo, MAT.splash, drops.length);
  drops.forEach((d, i) => {
    _q.setFromEuler(_e.set(0, d.ry, 0));
    _m.compose(_p.set(d.x, d.y, d.z), _q, _s.setScalar(d.sx));
    mesh.setMatrixAt(i, _m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius += 3;
  mesh.userData.ownGeometry = true;
  mesh.onBeforeRender = tick;
  return mesh;
}

export function buildScenery(terrain, index, seed, clear = []) {
  const r = mulberry32(seed * 131 + index * 104729 + 7);
  const zTop = -index * CHUNK_LEN;
  const group = new THREE.Group();
  const owned = [];
  const blocked = (x, z, pad) => clear.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.rad + pad) ** 2);
  const spot = (minDx, maxDx) => {
    const z = zTop - r() * CHUNK_LEN;
    const x = terrain.centerX(z) + (r() < 0.5 ? -1 : 1) * (minDx + r() * (maxDx - minDx));
    return { x, z, s: terrain.shape(x, z) };
  };
  const jitter = (base, amount) => base.clone().multiplyScalar(1 - amount / 2 + r() * amount);

  const firs = [], snowFirs = [];
  for (let k = 0; k < 170 && firs.length + snowFirs.length < 58; k++) {
    const p = spot(52, 112);
    if (p.s < 26 || p.s > 92 || blocked(p.x, p.z, 4)) continue;
    const h = 8 + r() * 8;
    const item = {
      x: p.x, y: surfaceHeight(terrain, p.x, p.z) - 0.5, z: p.z, sx: h * 0.34, sy: h, ry: r() * 6.28,
      color: _c.setRGB(0.86 + r() * 0.24, 0.9 + r() * 0.2, 0.86 + r() * 0.18).clone(),
    };
    (p.s > 50 + r() * 14 ? snowFirs : firs).push(item);
  }
  instanced(group, owned, GEO.fir, MAT.veg, firs);
  instanced(group, owned, GEO.snowFir, MAT.veg, snowFirs);

  const leafy = [];
  for (let k = 0; k < 40 && leafy.length < 7; k++) {
    const p = spot(48, 66);
    if (p.s < 18 || p.s > 36 || blocked(p.x, p.z, 6)) continue;
    const h = 6 + r() * 3;
    const autumn = r() < 0.15;
    leafy.push({
      x: p.x, y: surfaceHeight(terrain, p.x, p.z) - 0.3, z: p.z, sx: h * 0.62, sy: h, ry: r() * 6.28,
      color: autumn ? new THREE.Color(2.4, 1.3, 0.4) : jitter(new THREE.Color(1, 1, 1), 0.25),
    });
  }
  instanced(group, owned, GEO.broadleaf, MAT.veg, leafy);

  const rocks = [];
  for (let k = 0; k < 90 && rocks.length < 46; k++) {
    const p = spot(18, 150);
    if (p.s > 110) continue;
    const near = Math.abs(p.x - terrain.centerX(p.z)) < 38;
    const size = near ? 0.35 + r() * 0.5 : 0.9 + r() * 2.8;
    if (!near && blocked(p.x, p.z, size + 2)) continue;
    const slope = Math.abs(surfaceHeight(terrain, p.x + 1, p.z) - surfaceHeight(terrain, p.x - 1, p.z)) / 2;
    if (!near && slope > 1.1) continue;
    rocks.push({
      x: p.x, y: surfaceHeight(terrain, p.x, p.z) - size * (0.35 + slope * 0.6), z: p.z,
      sx: size * (0.9 + r() * 0.5), sy: size * (0.5 + r() * 0.4), sz: size * (0.9 + r() * 0.4),
      rx: r() * 0.6, ry: r() * 6.28, rz: r() * 0.6,
      color: jitter(ROCK_TONES[Math.floor(r() * ROCK_TONES.length)], 0.2),
    });
  }
  for (let k = 0; k < 12; k++) {
    const z = zTop - r() * CHUNK_LEN;
    const x = creekX(terrain, z) + (r() < 0.5 ? -1 : 1) * (2.6 + r() * 2.2);
    const size = 0.25 + r() * 0.45;
    rocks.push({
      x, y: surfaceHeight(terrain, x, z) - size * 0.3, z, sx: size, sy: size * 0.6, sz: size * 1.1,
      ry: r() * 6.28, color: jitter(ROCK_TONES[1], 0.2),
    });
  }
  instanced(group, owned, GEO.rock, MAT.rock, rocks);

  const grass = [];
  for (let k = 0; k < 640 && grass.length < 420; k++) {
    const z = zTop - r() * CHUNK_LEN;
    const x = terrain.centerX(z) + (r() * 2 - 1) * 72;
    if (terrain.shape(x, z) > 34 || Math.abs(x - creekX(terrain, z)) < 3.2) continue;
    const h = 0.8 + r() * 0.9;
    grass.push({
      x, y: surfaceHeight(terrain, x, z) - 0.05, z, sx: 1.1 + r() * 0.7, sy: h, ry: r() * 6.28,
      color: jitter(GRASS_TONES[Math.floor(r() * GRASS_TONES.length)], 0.2),
    });
  }
  instanced(group, owned, GEO.grass, MAT.grass, grass);

  const flowers = [];
  for (let patch = 0; patch < 11; patch++) {
    const cz = zTop - r() * CHUNK_LEN;
    const cx = terrain.centerX(cz) + (r() * 2 - 1) * 58;
    if (terrain.shape(cx, cz) > 26) continue;
    const tone = FLOWER_TONES[Math.floor(r() * FLOWER_TONES.length)];
    for (let k = 0; k < 13; k++) {
      const x = cx + (r() * 2 - 1) * 5, z = cz + (r() * 2 - 1) * 5;
      if (Math.abs(x - creekX(terrain, z)) < 3) continue;
      const s = 0.8 + r() * 0.6;
      flowers.push({ x, y: surfaceHeight(terrain, x, z), z, sx: s, ry: r() * 6.28, color: r() < 0.25 ? FLOWER_TONES[0] : tone });
    }
  }
  instanced(group, owned, GEO.flower, MAT.flower, flowers);

  const huts = [];
  const hutCount = r() < 0.55 ? (r() < 0.25 ? 2 : 1) : 0;
  for (let k = 0; k < 24 && huts.length < hutCount; k++) {
    const p = spot(24, 48);
    if (p.s > 28 || blocked(p.x, p.z, 8)) continue;
    const sc = 0.62 + r() * 0.18;
    const hs = [[-2.6, -3], [2.6, -3], [-2.6, 3], [2.6, 3]].map(([dx, dz]) => surfaceHeight(terrain, p.x + dx * sc, p.z + dz * sc));
    const lo = Math.min(...hs), hi = Math.max(...hs);
    if (hi - lo > 4) continue;
    const right = p.x > terrain.centerX(p.z);
    huts.push({ x: p.x, y: (lo + hi) / 2 - 0.4, z: p.z, sx: sc, ry: (right ? -1 : 1) * Math.PI / 2 + (r() - 0.5) * 0.4 });
  }
  instanced(group, owned, GEO.chalet, MAT.build, huts);

  const cows = [];
  if (r() < 0.6) {
    const p = spot(14, 46);
    if (p.s < 22 && !blocked(p.x, p.z, 4)) {
      const n = 3 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) {
        const x = p.x + (r() * 2 - 1) * 7, z = p.z + (r() * 2 - 1) * 7;
        cows.push({
          x, y: surfaceHeight(terrain, x, z) - 0.05, z, sx: 0.95 + r() * 0.15, ry: r() * 6.28,
          color: r() < 0.3 ? new THREE.Color(1.25, 1.15, 1.05) : jitter(new THREE.Color(1, 1, 1), 0.2),
        });
      }
    }
  }
  instanced(group, owned, GEO.cow, MAT.build, cows);

  const clouds = [];
  const cloudCount = 1 + Math.floor(r() * 3);
  for (let k = 0; k < cloudCount; k++) {
    const z = zTop - r() * CHUNK_LEN;
    const x = terrain.centerX(z) + (r() * 2 - 1) * 60;
    const s = 11 + r() * 12;
    clouds.push({ x, y: terrain.base(z) + 175 + r() * 90, z, sx: s * 1.4, sy: s * 0.7, sz: s, ry: r() * 6.28 });
  }
  instanced(group, owned, GEO.cloud, MAT.cloud, clouds);

  const { water, splashes: drops } = creek(terrain, zTop, seed % 97);
  water.receiveShadow = true;
  group.add(water);
  owned.push(water);
  if (drops) {
    group.add(drops);
    owned.push(drops);
  }

  return {
    group,
    dispose() {
      for (const o of owned) {
        if (o.isInstancedMesh) o.dispose();
        if (!o.isInstancedMesh || o.userData.ownGeometry) o.geometry.dispose();
      }
    },
  };
}
