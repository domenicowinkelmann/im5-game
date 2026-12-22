import * as THREE from 'three';
import { CHUNK_LENGTH } from '../shared/economy.js';

export const CHUNK_LEN = CHUNK_LENGTH;
const X_MIN = -300, X_MAX = 300;
const X_SEGS = 120, Z_SEGS = 48;
const DX = (X_MAX - X_MIN) / X_SEGS, DZ = CHUNK_LEN / Z_SEGS;

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  const top = a + (b - a) * u, bot = c + (d - c) * u;
  return top + (bot - top) * v;
}

export function fbm(x, z, seed, oct = 4) {
  let s = 0, amp = 1, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += amp * (vnoise(x * f, z * f, seed + i * 17) * 2 - 1);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return s / norm;
}

export class Terrain {
  constructor(seed) {
    this.seed = seed | 0;
    this.phase = (this.seed % 1000) * 0.01;
  }
  centerX(z) {
    return 55 * Math.sin(z * 0.0021 + this.phase) + 22 * Math.sin(z * 0.0059 + 1.3);
  }
  base(z) {
    return 0.38 * z + 40 * fbm(z * 0.0016, 0.5, this.seed + 5, 3);
  }
  shape(x, z) {
    const dx = x - this.centerX(z);
    const adx = Math.abs(dx);
    let s = 0.0105 * dx * dx;
    s += fbm(x * 0.012, z * 0.012, this.seed, 4) * (5 + adx * 0.35);
    s += Math.max(0, fbm(x * 0.03, z * 0.03, this.seed + 99, 2)) * 7;
    return s;
  }
  height(x, z) {
    return this.base(z) + this.shape(x, z);
  }
}

export function creekX(terrain, z) {
  return terrain.centerX(z) + 4 * Math.sin(z * 0.013 + terrain.phase) + 2 * Math.sin(z * 0.041);
}

export function surfaceHeight(terrain, x, z) {
  const fc = (THREE.MathUtils.clamp(x, X_MIN, X_MAX - 0.001) - X_MIN) / DX;
  const c = Math.floor(fc), u = fc - c;
  const index = Math.floor(-z / CHUNK_LEN);
  const fr = (-index * CHUNK_LEN - z) / DZ;
  const r = Math.min(Math.floor(fr), Z_SEGS - 1), v = fr - r;
  const x0 = X_MIN + c * DX, x1 = x0 + DX;
  const z0 = -index * CHUNK_LEN - r * DZ, z1 = z0 - DZ;
  const hb = terrain.height(x1, z0), hc = terrain.height(x0, z1);
  if (u + v <= 1) {
    const ha = terrain.height(x0, z0);
    return ha + (hb - ha) * u + (hc - ha) * v;
  }
  const hd = terrain.height(x1, z1);
  return hd + (hc - hd) * (1 - u) + (hb - hd) * (1 - v);
}

const C = {
  meadow: new THREE.Color('#587a37'),
  meadow2: new THREE.Color('#7c9a48'),
  lush: new THREE.Color('#3f662b'),
  dry: new THREE.Color('#9aa457'),
  scree: new THREE.Color('#a1978a'),
  rock: new THREE.Color('#867d73'),
  rockWarm: new THREE.Color('#94806b'),
  rockDark: new THREE.Color('#5c554f'),
  snow: new THREE.Color('#f1f5fa'),
  snowShade: new THREE.Color('#d6e0ec'),
};

function tileable(size, periods, seed) {
  const grids = periods.map((p, k) => {
    const g = new Float32Array(p * p);
    for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) g[j * p + i] = hash(i, j, seed + k * 13);
    return g;
  });
  const out = new Float32Array(size * size);
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s = 0, amp = 1;
      for (let k = 0; k < periods.length; k++) {
        const p = periods[k], g = grids[k];
        const fx = (x / size) * p, fy = (y / size) * p;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        let u = fx - ix, v = fy - iy;
        u = u * u * (3 - 2 * u);
        v = v * v * (3 - 2 * v);
        const i1 = (ix + 1) % p, j1 = (iy + 1) % p;
        const a = g[iy * p + ix], b = g[iy * p + i1], c = g[j1 * p + ix], d = g[j1 * p + i1];
        s += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
        amp *= 0.5;
      }
      out[y * size + x] = s;
      lo = Math.min(lo, s);
      hi = Math.max(hi, s);
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

function detailTexture() {
  const S = 256;
  const chans = [tileable(S, [4, 8, 16], 11), tileable(S, [8, 16, 32, 64], 23), tileable(S, [16, 32, 64], 37), tileable(S, [32, 64, 128], 51)];
  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = Math.round(chans[c][i] * 255);
  const tex = new THREE.DataTexture(data, S, S);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

const DETAIL_PARS = `
uniform sampler2D tDetail;
uniform vec3 snowLit;
uniform vec3 snowShade;
varying vec3 vWPos;
varying vec3 vWNormal;
varying float vSnow;
vec4 wallSample(vec2 scale, vec2 w) {
  vec4 a = texture2D(tDetail, vWPos.zy * scale);
  vec4 b = texture2D(tDetail, vWPos.xy * scale);
  return (a * w.x + b * w.y) / max(w.x + w.y, 1e-4);
}`;

const DETAIL_FRAGMENT = `
{
  vec3 wn = normalize(vWNormal);
  vec2 side = pow(abs(wn.xz), vec2(3.0));
  float rockAmt = smoothstep(0.12, 0.4, 1.0 - wn.y);
  float meadow = 1.0 - rockAmt;
  vec4 strata = wallSample(vec2(0.0022, 0.028), side);
  vec4 gully = wallSample(vec2(0.006, 0.0012), side);
  vec4 ground = texture2D(tDetail, vWPos.xz * 0.0016);
  vec4 grain = texture2D(tDetail, vWPos.xz * 0.04);
  float runnel = gully.g * 0.75 + strata.a * 0.25;
  float rockMod = mix(0.8, 1.14, strata.g) * mix(0.74, 1.06, smoothstep(0.2, 0.6, runnel)) * mix(0.9, 1.08, ground.r);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), rockAmt * 0.3);
  diffuseColor.rgb *= mix(1.0, rockMod, rockAmt);
  diffuseColor.rgb *= mix(1.0, mix(0.86, 1.12, ground.r) * mix(0.93, 1.06, grain.a), meadow);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.04, 0.8), meadow * smoothstep(0.55, 0.85, ground.g) * 0.5);
  float hold = wn.y + (ground.g - 0.5) * 0.18 + (strata.r - 0.5) * 0.16;
  float fr = fwidth(runnel) * 1.5, fh = fwidth(hold) * 1.5;
  float couloir = 1.0 - smoothstep(0.22 - fr, 0.42 + fr, runnel);
  float cover = smoothstep(0.35, 0.65, vSnow * max(smoothstep(0.36 - fh, 0.48 + fh, hold), couloir));
  vec3 snowCol = mix(snowShade, snowLit, smoothstep(0.25, 0.6, wn.y)) * mix(0.94, 1.03, grain.a);
  diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, cover);
}`;

const DETAIL = { value: null };

export const TERRAIN_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0,
});
TERRAIN_MATERIAL.onBeforeCompile = (shader) => {
  DETAIL.value ||= detailTexture();
  shader.uniforms.tDetail = DETAIL;
  shader.uniforms.snowLit = { value: C.snow };
  shader.uniforms.snowShade = { value: C.snowShade };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float snow;\nvarying vec3 vWPos;\nvarying vec3 vWNormal;\nvarying float vSnow;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNormal = normalize(mat3(modelMatrix) * normal);\nvSnow = snow;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${DETAIL_PARS}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${DETAIL_FRAGMENT}`);
};
TERRAIN_MATERIAL.customProgramCacheKey = () => 'terrain-detail';

export function buildChunkGeometry(terrain, index) {
  const z0 = -index * CHUNK_LEN;
  const cols = X_SEGS + 1, rows = Z_SEGS + 1;
  const dxStep = DX, dzStep = DZ;
  const pos = new Float32Array(cols * rows * 3);
  const col = new Float32Array(cols * rows * 3);
  const nrm = new Float32Array(cols * rows * 3);
  const snow = new Float32Array(cols * rows);
  const shapes = new Float32Array(cols * rows);

  for (let r = 0; r < rows; r++) {
    const z = z0 - r * dzStep;
    const b = terrain.base(z);
    for (let c = 0; c < cols; c++) {
      const x = X_MIN + c * dxStep;
      const s = terrain.shape(x, z);
      const i = r * cols + c;
      pos[i * 3] = x; pos[i * 3 + 1] = b + s; pos[i * 3 + 2] = z;
      shapes[i] = s;
    }
  }

  const tmp = new THREE.Color(), rockTone = new THREE.Color();
  const clamp01 = (v) => THREE.MathUtils.clamp(v, 0, 1);
  for (let r = 0; r < rows; r++) {
    const creek = creekX(terrain, z0 - r * dzStep);
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], s = shapes[i];
      const l = shapes[r * cols + Math.max(c - 1, 0)], rr = shapes[r * cols + Math.min(c + 1, cols - 1)];
      const slope = Math.abs(rr - l) / (2 * dxStep);
      const n = fbm(x * 0.05, z * 0.05, terrain.seed + 31, 2);
      const patch = fbm(x * 0.014, z * 0.014, terrain.seed + 77, 2);
      const rockiness = clamp01((s - 14) / 35 + slope * 0.8 + n * 0.15);
      tmp.copy(C.meadow).lerp(C.meadow2, n * 0.5 + 0.5);
      if (patch > 0.15) tmp.lerp(C.dry, clamp01((patch - 0.15) * 2.2) * 0.55);
      const dc = Math.abs(x - creek);
      if (dc < 14) tmp.lerp(C.lush, (1 - dc / 14) * 0.65);
      const band = Math.sin(y * 0.32 + n * 2.5);
      rockTone.copy(C.rock).lerp(band > 0.35 ? C.rockWarm : C.rockDark, Math.abs(band) * 0.45);
      if (rockiness > 0.25 && rockiness < 0.65) tmp.lerp(C.scree, (0.2 - Math.abs(rockiness - 0.45)) * 2.5 * clamp01(slope));
      tmp.lerp(rockTone, rockiness);
      if (rockiness > 0.8 && n < -0.15) tmp.lerp(C.rockDark, 0.5);
      const snowLine = 72 + n * 18 + patch * 10;
      snow[i] = clamp01((s - snowLine) / 14);
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
  }

  const above = new Float32Array(cols), below = new Float32Array(cols);
  for (let c = 0; c < cols; c++) {
    const x = X_MIN + c * dxStep;
    above[c] = terrain.height(x, z0 + dzStep);
    below[c] = terrain.height(x, z0 - rows * dzStep);
  }
  const hAt = (r, c) => (r < 0 ? above[c] : r >= rows ? below[c] : pos[(r * cols + c) * 3 + 1]);
  const nv = new THREE.Vector3();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const c0 = Math.max(c - 1, 0), c1 = Math.min(c + 1, cols - 1);
      const dhdx = (hAt(r, c1) - hAt(r, c0)) / ((c1 - c0) * dxStep);
      const dhdz = (hAt(r - 1, c) - hAt(r + 1, c)) / (2 * dzStep);
      nv.set(-dhdx, 1, -dhdz).normalize().toArray(nrm, (r * cols + c) * 3);
    }
  }

  const idx = [];
  for (let r = 0; r < Z_SEGS; r++) {
    for (let c = 0; c < X_SEGS; c++) {
      const a = r * cols + c, b = a + 1, cc = a + cols, d = cc + 1;
      idx.push(a, b, cc, b, d, cc);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('snow', new THREE.BufferAttribute(snow, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}
