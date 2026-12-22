import * as THREE from 'three';
import { getItem } from '../shared/items.js';
import { POWERUPS } from '../shared/economy.js';
import { suitTextures, bodyColor } from './suitDesign.js';
import { buildDude, loadCharacter, foldArms } from './characters.js';

const G = 9.81;
const SINK = 5.3;
const DRAG = 0.00135;
const MIN_V = 16, MAX_V = 85;
const NEUTRAL_PITCH = -0.26;
const PITCH_RANGE = 0.62;
const TURN_RATE = 1.45;
const MAX_YAW = 1.15;
const MODEL_SCALE = 1.7;

const clamp = THREE.MathUtils.clamp;
const FOLD = 1.45;
const _screenUp = new THREE.Vector3(), _turn = new THREE.Quaternion(), _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const ease = (a, b, x) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export const jetLanes = () => {
  const jet = POWERUPS.jetpack;
  return Array.from({ length: jet.lanes }, (_, k) => (k - (jet.lanes - 1) / 2) * jet.laneGap);
};

export function jetTrack(terrain, x0, z0, pace) {
  const jet = POWERUPS.jetpack;
  const speed = jet.speed * pace, len = speed * jet.seconds, z1 = z0 - len;
  const off = clamp(x0 - terrain.centerX(z0), -jet.maxBase, jet.maxBase);
  const xa = terrain.centerX(z0) + off, xb = terrain.centerX(z1) + off * 0.4;
  const half = jet.laneGap * (jet.lanes / 2) + 4;
  const need = [];
  for (let d = 0; d <= len + 0.1; d += 12) {
    const z = z0 - d, x = xa + (xb - xa) * (d / len);
    let h = -Infinity;
    for (let k = -3; k <= 3; k++) h = Math.max(h, terrain.height(x + (k / 3) * half, z));
    need.push([d, h + jet.altitude]);
  }
  const ya = need[0][1], yb = need[need.length - 1][1];
  const lift = Math.max(0, ...need.map(([d, h]) => h - (ya + (yb - ya) * (d / len))));
  return { z0, z1, len, speed, spacing: jet.coinSpacing * pace, xa, xb, ya: ya + lift, yb: yb + lift };
}

export const trackX = (t, z) => t.xa + (t.xb - t.xa) * ((t.z0 - z) / t.len);
export const trackY = (t, z) => t.ya + (t.yb - t.ya) * ((t.z0 - z) / t.len);
export const cruiseSpeed = (pace) => pace * Math.sqrt((G * Math.sin(-NEUTRAL_PITCH)) / DRAG);

function shadowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

function wingShape(lm) {
  const hx = lm.handX + 0.05, hz = lm.handZ, sz = lm.shoulderZ, fx = lm.footX, fz = lm.footZ, hip = lm.hipZ;
  const P = (x, z) => [x, -z];
  const shape = new THREE.Shape();
  shape.moveTo(...P(0, sz - 0.12));
  for (const s of [1, -1]) {
    const pts = s === 1 ? [
      ['l', s * 0.24, sz - 0.07], ['l', s * hx, hz - 0.07], ['l', s * (hx + 0.05), hz + 0.06],
      ['q', s * hx * 0.55, hip - 0.12, s * 0.36, hip + 0.16], ['l', s * (fx + 0.1), fz - 0.1],
      ['l', s * (fx + 0.03), fz + 0.06], ['q', s * fx * 0.45, fz - 0.06, 0, fz - 0.2],
    ] : [
      ['q', s * fx * 0.45, fz - 0.06, s * (fx + 0.03), fz + 0.06], ['l', s * (fx + 0.1), fz - 0.1],
      ['l', s * 0.36, hip + 0.16], ['q', s * hx * 0.55, hip - 0.12, s * (hx + 0.05), hz + 0.06],
      ['l', s * hx, hz - 0.07], ['l', s * 0.24, sz - 0.07], ['l', 0, sz - 0.12],
    ];
    for (const [kind, ...v] of pts) {
      if (kind === 'l') shape.lineTo(...P(v[0], v[1]));
      else shape.quadraticCurveTo(...P(v[0], v[1]), ...P(v[2], v[3]));
    }
  }
  return { shape, hx: hx + 0.05, zMin: sz - 0.12, zMax: fz + 0.06 };
}

function wingUv(lm) {
  const { hx, zMin, zMax } = wingShape(lm);
  return (x, z) => [x / (2 * (hx + 0.06)) + 0.5, (zMax - z) / (zMax - zMin)];
}

function subdivide(source, levels) {
  let pos = Array.from(source.attributes.position.array);
  let idx = Array.from(source.index.array);
  for (let l = 0; l < levels; l++) {
    const cache = new Map(), next = [];
    const mid = (a, b) => {
      const key = a < b ? a * 65536 + b : b * 65536 + a;
      let m = cache.get(key);
      if (m === undefined) {
        m = pos.length / 3;
        pos.push((pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2);
        cache.set(key, m);
      }
      return m;
    };
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    idx = next;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  return g;
}

const SHELL_PUSH = 0.016;
const _vp = new THREE.Vector3(), _sc = new THREE.Vector3(), _vn = new THREE.Vector3(), _vt = new THREE.Vector3();
const _bm = new THREE.Matrix4();

function worldNormal(mesh, i, out) {
  const n = mesh.geometry.attributes.normal;
  if (!mesh.isSkinnedMesh) return out.fromBufferAttribute(n, i).transformDirection(mesh.matrixWorld);
  const idx = mesh.geometry.attributes.skinIndex, wt = mesh.geometry.attributes.skinWeight;
  const bones = mesh.skeleton.bones, inv = mesh.skeleton.boneInverses;
  out.set(0, 0, 0);
  for (let k = 0; k < 4; k++) {
    const w = wt.getComponent(i, k);
    if (!w) continue;
    const b = idx.getComponent(i, k);
    _bm.multiplyMatrices(bones[b].matrixWorld, inv[b]).multiply(mesh.bindMatrix);
    out.addScaledVector(_vt.fromBufferAttribute(n, i).transformDirection(_bm), w);
  }
  return out.normalize();
}

function makeShellMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 suitUv;
attribute float suitMask;
attribute float suitPush;
varying vec2 vSuitUv;
varying float vSuitMask;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed += normalize(normal) * suitPush;
vSuitUv = suitUv;
vSuitMask = suitMask;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vSuitUv;
varying float vSuitMask;`)
      .replace('#include <clipping_planes_fragment>', `if (vSuitMask < 0.5) discard;
#include <clipping_planes_fragment>`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
diffuseColor *= texture2D(map, vSuitUv);
#endif`)
      .replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP
totalEmissiveRadiance *= texture2D(emissiveMap, vSuitUv).rgb;
#endif`);
  };
  return m;
}

function dressBody(body, material) {
  if (body.dressed) return;
  body.dressed = true;
  const lm = body.landmarks, toUv = wingUv(lm);
  const neck = lm.shoulderZ - 0.1, wrist = lm.handX - 0.02, ankle = lm.footZ - 0.16;
  body.group.updateMatrixWorld(true);
  const meshes = [];
  body.group.traverse((o) => { if (o.isMesh && !o.userData.overSuit && !o.userData.suitShell) meshes.push(o); });
  for (const src of meshes) {
    const geo = src.geometry;
    if (!geo.attributes.normal) continue;
    const n = geo.attributes.position.count;
    const uv = new Float32Array(n * 2), mask = new Float32Array(n), push = new Float32Array(n);
    const scale = SHELL_PUSH / Math.max(1e-6, _sc.setFromMatrixScale(src.matrixWorld).x);
    let any = false;
    for (let i = 0; i < n; i++) {
      src.getVertexPosition(i, _vp).applyMatrix4(src.matrixWorld);
      const ax = Math.abs(_vp.x);
      const back = worldNormal(src, i, _vn).y > -0.1;
      const covered = back && !(_vp.z < neck && ax < lm.shoulderX) && ax < wrist && _vp.z < ankle;
      mask[i] = covered ? 1 : 0;
      any ||= covered;
      const [u, v] = toUv(_vp.x, _vp.z);
      uv[i * 2] = u;
      uv[i * 2 + 1] = v;
      push[i] = scale;
    }
    if (!any) continue;
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) {
      if (geo.attributes[name]) g.setAttribute(name, geo.attributes[name]);
    }
    if (geo.index) g.setIndex(geo.index);
    g.setAttribute('suitUv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('suitMask', new THREE.BufferAttribute(mask, 1));
    g.setAttribute('suitPush', new THREE.BufferAttribute(push, 1));
    const shell = src.isSkinnedMesh ? new THREE.SkinnedMesh(g, material) : new THREE.Mesh(g, material);
    if (src.isSkinnedMesh) shell.bind(src.skeleton, src.bindMatrix);
    shell.userData.suitShell = true;
    shell.castShadow = true;
    shell.frustumCulled = false;
    src.add(shell);
  }
}

function buildWing(lm) {
  const { shape, hx } = wingShape(lm);
  const flat = new THREE.ShapeGeometry(shape, 8).rotateX(-Math.PI / 2);
  const geo = subdivide(flat, 3);
  flat.dispose();
  const toUv = wingUv(lm);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const base = new Float32Array(pos.count);
  const flutter = new Float32Array(pos.count);
  const bx = new Float32Array(pos.count), bz = new Float32Array(pos.count), weight = new Float32Array(pos.count);
  const edge = lm.hipZ + 0.16, sx = lm.shoulderX;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), ax = Math.abs(x);
    bx[i] = x;
    bz[i] = z;
    const side = ease(sx, sx + 0.3, ax);
    const k = clamp((edge - z) / (edge - lm.handZ), 0, 1);
    weight[i] = k * k * (3 - 2 * k) * side;
    const [u, v] = toUv(x, z);
    uv.setXY(i, u, v);
    base[i] = 0.05 * ax;
    pos.setY(i, base[i]);
    flutter[i] = clamp(1 - v * 1.6, 0, 1) * clamp(ax / hx + 0.3, 0, 1) * ease(sx, sx + 0.4, ax);
  }
  geo.computeVertexNormals();
  const outline = shape.getPoints(8).map((p) => toUv(p.x, -p.y));
  return { geo, outline, base, flutter, bx, bz, weight };
}

const RIBBON_MATERIAL = new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
RIBBON_MATERIAL.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float edge;\nvarying float vEdge;\nvarying float vDepth;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvEdge = edge;\nvDepth = -mvPosition.z;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vEdge;\nvarying float vDepth;')
    .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= smoothstep(0.0, 0.6, 1.0 - abs(vEdge)) * smoothstep(2.5, 7.0, vDepth);');
};
RIBBON_MATERIAL.customProgramCacheKey = () => 'ribbon-soft';

class Ribbon {
  constructor(scene, n = 42, width = 0.32) {
    this.n = n; this.width = width; this.pts = [];
    this.posArr = new Float32Array(n * 2 * 3);
    this.colArr = new Float32Array(n * 2 * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.colArr, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, k) => (k % 2 ? -1 : 1)), 1));
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, RIBBON_MATERIAL);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.tmpC = new THREE.Color();
  }
  reset() { this.pts.length = 0; this.mesh.visible = false; }
  push(p, side) {
    const pt = this.pts.length >= this.n ? this.pts.pop() : { p: new THREE.Vector3(), s: new THREE.Vector3() };
    pt.p.copy(p); pt.s.copy(side);
    this.pts.unshift(pt);
  }
  update(colorFn) {
    const L = this.pts.length;
    if (L < 2) { this.mesh.visible = false; return; }
    this.mesh.visible = true;
    for (let i = 0; i < this.n; i++) {
      const has = i < L;
      const pt = this.pts[Math.min(i, L - 1)];
      const f = i / (this.n - 1);
      const w = has ? this.width * (1 - f * 0.6) : 0;
      const o = i * 6;
      this.posArr[o] = pt.p.x + pt.s.x * w; this.posArr[o + 1] = pt.p.y + pt.s.y * w; this.posArr[o + 2] = pt.p.z + pt.s.z * w;
      this.posArr[o + 3] = pt.p.x - pt.s.x * w; this.posArr[o + 4] = pt.p.y - pt.s.y * w; this.posArr[o + 5] = pt.p.z - pt.s.z * w;
      colorFn(f, this.tmpC);
      const a = has ? (1 - f) * 0.8 : 0;
      const c = i * 8;
      for (const k of [0, 4]) {
        this.colArr[c + k] = this.tmpC.r; this.colArr[c + k + 1] = this.tmpC.g;
        this.colArr[c + k + 2] = this.tmpC.b; this.colArr[c + k + 3] = a;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

export class Player {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.model = new THREE.Group();
    this.group.add(this.model);

    this.suitMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, side: THREE.DoubleSide });
    this.shellMat = makeShellMaterial();
    this.accentMat = new THREE.MeshStandardMaterial({ color: '#1d2633', roughness: 0.6 });
    this.dudeMats = {
      body: new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.55 }),
      accent: this.accentMat,
      skin: new THREE.MeshStandardMaterial({ color: '#f1c7a5', roughness: 0.8 }),
      helmet: new THREE.MeshStandardMaterial({ color: '#f6f6f6', roughness: 0.22, metalness: 0.1 }),
      visor: new THREE.MeshStandardMaterial({ color: '#1a2433', roughness: 0.06, metalness: 0.7, emissive: '#1d3a66', emissiveIntensity: 0.4 }),
    };
    this.dude = buildDude(this.dudeMats);
    this.charToken = 0;
    this.wing = new THREE.Mesh(new THREE.BufferGeometry(), this.suitMat);
    this.wing.castShadow = true;
    this.model.add(this.wing);
    this.useBody(this.dude, 'dude');
    this.model.scale.setScalar(MODEL_SCALE);
    scene.add(this.group);
    this.showLight = new THREE.PointLight('#fff1dc', 0, 16, 2);
    scene.add(this.showLight);
    this.fold = 0;

    this.flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 1.1, 10).rotateX(Math.PI / 2).translate(0, 0.12, 1.2),
      new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.model.add(this.flame);
    this.bubble = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 24, 16),
      new THREE.MeshBasicMaterial({ color: POWERUPS.shield.color, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.group.add(this.bubble);
    this.magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.12, 8, 40).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: POWERUPS.magnet.color, transparent: true, opacity: 0.7, depthWrite: false }),
    );
    this.group.add(this.magnetRing);
    this.setEffects({});

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), color: '#0b1a10', transparent: true, opacity: 0, depthWrite: false }),
    );
    this.shadow.renderOrder = 1;
    this.shadow.visible = false;
    this.shadowOn = false;
    scene.add(this.shadow);
    this._n = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    this.trails = [new Ribbon(scene), new Ribbon(scene)];
    this.trailC1 = new THREE.Color('#ffffff');
    this.trailC2 = new THREE.Color('#ffffff');
    this.rainbow = false;

    this.pos = this.group.position;
    this.yaw = 0; this.pitch = NEUTRAL_PITCH; this.roll = 0; this.speed = 38;
    this.pace = 1;
    this.track = null;
    if (this.showLight) this.showLight.intensity = 0;
    this.clearance = 99;
    this._tip = new THREE.Vector3();
    this._side = new THREE.Vector3();
    this.setLoadout({});
  }

  useBody(body, key) {
    if (this.body) this.model.remove(this.body.group);
    if (!body.bounds) {
      foldArms(body, 0);
      body.group.updateMatrixWorld(true);
      body.bounds = new THREE.Box3().setFromObject(body.group, true);
      dressBody(body, this.shellMat);
    }
    this.body = body;
    this.bodyKey = key;
    this.model.add(body.group);
    body.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const w = buildWing(body.landmarks);
    this.wing.geometry.dispose();
    this.wing.geometry = w.geo;
    this.wingData = w;
    this.tip = { x: body.landmarks.handX + 0.1, z: body.landmarks.handZ + 0.06 };
    if (this.suit) this.applySuit();
    this.setFold(this.fold ?? 0);
  }

  setFold(f) {
    this.fold = f;
    if (!this.body || !this.wingData) return;
    foldArms(this.body, f * FOLD);
    const w = this.wingData, pos = this.wing.geometry.attributes.position, lm = this.body.landmarks;
    for (let i = 0; i < pos.count; i++) {
      const s = Math.sign(w.bx[i]), a = -s * f * FOLD * w.weight[i];
      const px = s * lm.shoulderX, dx = w.bx[i] - px, dz = w.bz[i] - lm.shoulderZ;
      const c = Math.cos(a), sn = Math.sin(a);
      pos.setX(i, px + dx * c + dz * sn);
      pos.setZ(i, lm.shoulderZ - dx * sn + dz * c);
    }
    pos.needsUpdate = true;
  }

  applySuit() {
    const suit = this.suit;
    const tex = suitTextures(suit, this.wingData.outline, this.bodyKey);
    const m = this.suitMat;
    m.map = tex.map;
    m.emissiveMap = tex.emissiveMap;
    m.emissive.set(tex.emissiveMap ? '#ffffff' : '#000000');
    m.metalness = suit.metal ? 0.55 : 0.05;
    m.roughness = suit.metal ? 0.3 : 0.62;
    m.needsUpdate = true;
    this.glowBase = tex.emissiveMap ? (suit.glow ? 1.1 : 0.8) : 0;
    m.emissiveIntensity = this.glowBase;
    const skin = suitTextures(suit, null, 'body', false), sh = this.shellMat;
    sh.map = skin.map;
    sh.emissiveMap = skin.emissiveMap;
    sh.emissive.copy(m.emissive);
    sh.metalness = m.metalness;
    sh.roughness = m.roughness;
    sh.emissiveIntensity = this.glowBase;
    sh.needsUpdate = true;
    this.fx = suit.fx ?? null;
    this.dudeMats.body.color.set(bodyColor(suit));
    this.dudeMats.body.metalness = suit.metal ? 0.6 : 0.05;
    this.dudeMats.body.roughness = suit.metal ? 0.3 : 0.55;
    this.accentMat.color.set(suit.accent || '#1d2633');
  }

  setLoadout(equipped) {
    const suit = getItem(equipped.suit) || getItem('suit_orange');
    const trail = getItem(equipped.trail) || getItem('trail_white');
    const ch = getItem(equipped.character) || getItem('char_dude');
    this.suit = suit;
    this.applySuit();
    this.trailC1.set(trail.color);
    this.trailC2.set(trail.color2 || trail.color);
    this.rainbow = !!trail.rainbow;
    const token = ++this.charToken;
    if (!ch.model) {
      if (this.bodyKey !== 'dude') this.useBody(this.dude, 'dude');
      return;
    }
    if (this.bodyKey === ch.model) return;
    loadCharacter(ch.model).then((body) => {
      if (token === this.charToken) this.useBody(body, ch.model);
    }, () => {
      if (token === this.charToken && this.bodyKey !== 'dude') this.useBody(this.dude, 'dude');
    });
  }

  setEffects({ jetpack = false, shield = false, magnet = false, grace = false } = {}) {
    this.flame.visible = jetpack;
    this.bubble.visible = shield;
    this.magnetRing.visible = magnet;
    this.blink = grace;
  }

  bounce(terrain) {
    const ground = terrain.height(this.pos.x, this.pos.z);
    this.pos.y = ground + 2.2;
    this.pitch = 0.3;
    this.clearance = 2.2;
  }

  reset(terrain) {
    const z = 0, x = terrain.centerX(z);
    this.pos.set(x, terrain.height(x, z) + 70, z);
    this.yaw = 0; this.pitch = NEUTRAL_PITCH; this.roll = 0; this.speed = 38;
    this.pace = 1;
    this.track = null;
    this.showLight.intensity = 0;
    if (this.fold) this.setFold(0);
    this.clearance = 70;
    this.group.visible = true;
    this.model.visible = true;
    this.shadowOn = false;
    this.setEffects({});
    this.trails.forEach((t) => t.reset());
  }

  forwardH(out) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }

  startJet(track) {
    const lanes = jetLanes();
    this.track = track;
    this.jetT = 0;
    this.jetY0 = this.pos.y;
    this.preSpeed = this.speed;
    this.laneX = this.pos.x - trackX(track, this.pos.z);
    this.lane = lanes.reduce((best, x, i) => (Math.abs(x - this.laneX) < Math.abs(lanes[best] - this.laneX) ? i : best), 0);
    this.laneDir = 0;
    this.laneWait = 0;
  }

  showcase(pos, camera, spin, t) {
    const b = this.body.bounds;
    const up = _screenUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    this.pos.copy(pos).addScaledVector(up, ((b.min.z + b.max.z) / 2) * MODEL_SCALE + Math.sin(t * 1.3) * 0.05);
    this.yaw = 0;
    this.pitch = Math.PI / 2;
    this.roll = 0;
    this.speed = 30;
    this.group.quaternion.copy(camera.quaternion).multiply(_turn.setFromEuler(_euler.set(Math.PI / 2, spin + Math.PI, 0)));
    this.setFold(1 - ease(0.12, 0.88, (1 - Math.cos(spin)) / 2));
    this.group.visible = true;
    this.model.visible = true;
    this.shadow.visible = false;
    this.flame.visible = false;
    this.bubble.visible = false;
    this.magnetRing.visible = false;
    this.showLight.position.lerpVectors(pos, camera.position, 0.55).y += 2.5;
    this.showLight.intensity = 40;
    this.animateSuit(t);
  }

  showSize() {
    const b = this.body.bounds;
    return {
      height: (b.max.z - b.min.z) * MODEL_SCALE,
      width: 2 * (this.body.landmarks.handX + 0.35) * MODEL_SCALE,
    };
  }

  hideShowcase() {
    this.group.visible = false;
    this.showLight.intensity = 0;
  }

  endJet() {
    if (!this.track) return;
    this.track = null;
    this.speed = Math.max(this.preSpeed, cruiseSpeed(this.pace));
    this.pitch = NEUTRAL_PITCH;
  }

  updateJet(dt, input) {
    const jet = POWERUPS.jetpack, t = this.track, lanes = jetLanes();
    this.jetT += dt;
    const k = Math.min(1, this.jetT / jet.blend), e = k * k * (3 - 2 * k);
    this.speed = this.preSpeed + (t.speed - this.preSpeed) * e;
    const dir = input.turn > 0.35 ? 1 : input.turn < -0.35 ? -1 : 0;
    this.laneWait -= dt;
    if (dir && (dir !== this.laneDir || this.laneWait <= 0)) {
      this.lane = clamp(this.lane + dir, 0, lanes.length - 1);
      this.laneWait = jet.laneSwitch;
    }
    this.laneDir = dir;
    this.laneX += (lanes[this.lane] - this.laneX) * Math.min(1, dt * 14);
    const x0 = this.pos.x;
    this.pos.z -= this.speed * dt;
    this.pos.x = trackX(t, this.pos.z) + this.laneX;
    this.pos.y = this.jetY0 + (trackY(t, this.pos.z) - this.jetY0) * e;
    this.yaw += (Math.atan2(-(this.pos.x - x0), this.speed * dt) - this.yaw) * Math.min(1, dt * 12);
    this.pitch += (Math.atan((t.yb - t.ya) / t.len) * 0.6 - this.pitch) * Math.min(1, dt * 4);
  }

  update(dt, input, terrain, t) {
    if (!this.track) this.yaw = clamp(this.yaw - input.turn * TURN_RATE * dt, -MAX_YAW, MAX_YAW);
    this.roll += (-input.turn * 0.75 - this.roll) * Math.min(1, dt * 5);
    if (this.track) this.updateJet(dt, input);
    else this.updateGlide(dt, input);
    this.finishUpdate(terrain, t);
  }

  updateGlide(dt, input) {
    let target = NEUTRAL_PITCH + input.pitch * PITCH_RANGE;
    const pace = this.pace;
    if (this.speed < 20 * pace) target = Math.min(target, -0.35 + (this.speed / pace - MIN_V) * 0.05);
    this.pitch += (target - this.pitch) * Math.min(1, dt * 3.2);

    const acc = G * pace * -Math.sin(this.pitch) - (DRAG / pace) * this.speed * this.speed;
    this.speed = clamp(this.speed + acc * dt, MIN_V * pace, MAX_V * pace);

    const h = this.speed * Math.cos(this.pitch);
    this.pos.x += -Math.sin(this.yaw) * h * dt;
    this.pos.z += -Math.cos(this.yaw) * h * dt;
    this.pos.y += (this.speed * Math.sin(this.pitch) - SINK) * dt;
  }

  finishUpdate(terrain, t) {
    this.model.visible = !this.blink || Math.sin(t * 40) > -0.2;
    this.animateSuit(t);
    this.placeShadow(terrain);
    if (this.flame.visible) this.flame.scale.set(1, 1, 0.8 + Math.random() * 0.6);
    if (this.magnetRing.visible) this.magnetRing.rotation.y = t * 4;
    if (this.bubble.visible) this.bubble.material.opacity = 0.18 + Math.sin(t * 9) * 0.06;
    this.group.rotation.set(this.pitch, this.yaw, this.roll + Math.sin(t * 7) * 0.02);
    this.clearance = this.pos.y - terrain.height(this.pos.x, this.pos.z);

    this.group.updateMatrixWorld();
    this._side.set(1, 0, 0).applyQuaternion(this.group.quaternion);
    [-1, 1].forEach((s, i) => {
      this._tip.set(s * this.tip.x, 0.05, this.tip.z).applyMatrix4(this.model.matrixWorld);
      this.trails[i].push(this._tip, this._side);
    });
    this.updateTrails(t);
  }

  animateSuit(t) {
    const m = this.suitMat;
    if (this.fx === 'pulse') m.emissiveIntensity = this.glowBase * (0.65 + 0.35 * Math.sin(t * 4));
    else if (this.fx === 'twinkle') m.emissiveIntensity = this.glowBase * (0.6 + 0.4 * Math.abs(Math.sin(t * 2.3)));
    else if (this.fx === 'flow' && m.emissiveMap) m.emissiveMap.offset.x = (t * 0.06) % 1;
    this.shellMat.emissiveIntensity = m.emissiveIntensity;
    const w = this.wingData, pos = this.wing.geometry.attributes.position;
    const amp = 0.006 + Math.min(1, this.speed / 70) * 0.014;
    const fold = this.fold;
    for (let i = 0; i < pos.count; i++) {
      if (!(w.flutter[i] > 0 || w.weight[i] > 0)) continue;
      const loose = fold * w.weight[i] * (0.06 + 0.04 * Math.sin(t * 2.4 + w.bz[i] * 5));
      pos.setY(i, w.base[i] + Math.sin(t * 38 + w.bx[i] * 6 + w.bz[i] * 4) * amp * w.flutter[i] * (1 - fold * 0.8) + loose);
    }
    pos.needsUpdate = true;
  }

  placeShadow(terrain) {
    const { x, z } = this.pos;
    const h = terrain.height(x, z);
    const c = this.pos.y - h;
    const o = clamp(0.42 - c / 70, 0, 0.42);
    this.shadowOn = o > 0.01;
    if (!this.shadowOn) return;
    this.shadow.position.set(x, h + 0.3, z);
    this._n.set(terrain.height(x - 1.5, z) - terrain.height(x + 1.5, z), 3, terrain.height(x, z - 1.5) - terrain.height(x, z + 1.5)).normalize();
    this.shadow.quaternion.setFromUnitVectors(this._up, this._n);
    this.shadow.scale.setScalar(2.6 + c * 0.04);
    this.shadow.material.opacity = o;
  }

  updateTrails(t) {
    this.shadow.visible = this.group.visible && this.shadowOn;
    const fn = (f, out) => {
      if (this.rainbow) out.setHSL((f * 0.8 + t * 0.4) % 1, 0.9, 0.6);
      else out.copy(this.trailC1).lerp(this.trailC2, f);
    };
    this.trails.forEach((tr) => tr.update(fn));
  }
}
