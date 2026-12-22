import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { COIN_TYPES } from '../shared/economy.js';
import { SUN_DIR } from './atmosphere.js';
import { detectQuality } from './postfx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function skyEnvironment() {
  const W = 512, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const top = new THREE.Color('#2a64b8'), mid = new THREE.Color('#7aaadd'), haze = new THREE.Color('#e4ecf3');
  const rock = new THREE.Color('#7b8591'), snow = new THREE.Color('#eef3f8'), meadow = new THREE.Color('#717a5e'), shade = new THREE.Color('#4a5046');
  const glow = new THREE.Color('#ffe0b0'), c = new THREE.Color(), d = new THREE.Vector3();
  for (let j = 0; j < H; j++) {
    const lat = (0.5 - (j + 0.5) / H) * Math.PI;
    for (let i = 0; i < W; i++) {
      const lon = ((i + 0.5) / W - 0.5) * Math.PI * 2;
      d.set(Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat));
      const y = d.y;
      const ridge = 0.1 + 0.07 * Math.sin(lon * 3 + 1.3) + 0.04 * Math.sin(lon * 7.7) + 0.025 * Math.sin(lon * 17.3 + 2);
      if (y > ridge) {
        c.copy(haze).lerp(mid, Math.min(1, (y - ridge) / 0.3)).lerp(top, Math.max(0, (y - 0.35) / 0.65));
      } else if (y > -0.02) {
        const k = (y + 0.02) / (ridge + 0.02) + 0.18 * Math.sin(lon * 31 + y * 25);
        c.copy(rock).lerp(snow, THREE.MathUtils.smoothstep(k, 0.45, 0.8)).lerp(haze, 0.25);
      } else {
        c.copy(meadow).lerp(shade, Math.min(1, -y * 1.6)).lerp(haze, Math.max(0, 1 + y * 7) * 0.45);
      }
      const s = Math.max(0, d.dot(SUN_DIR));
      c.lerp(glow, Math.pow(s, 24) * 0.6);
      if (s > 0.9992) c.setRGB(1, 1, 1);
      c.convertLinearToSRGB();
      const o = (j * W + i) * 4;
      img.data[o] = c.r * 255;
      img.data[o + 1] = c.g * 255;
      img.data[o + 2] = c.b * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SKY_ENV = skyEnvironment();

function coinNormalMap() {
  const S = 256, h = new Float32Array(S * S);
  const dome = (d, r) => (d < r ? Math.sqrt(1 - (d / r) ** 2) : 0);
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const u = (i + 0.5) / S, v = (j + 0.5) / S;
      let z = 0;
      if (v < 0.045) {
        z = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 72);
      } else {
        const x = (u - 0.5) / 0.45, y = (v - 0.5) / 0.45, p = Math.hypot(x, y), a = Math.atan2(y, x);
        if (p < 1) {
          const b = Math.round(a / (Math.PI / 20)) * (Math.PI / 20);
          z = Math.max(z, 0.7 * dome(Math.hypot(x - Math.cos(b) * 0.92, y - Math.sin(b) * 0.92), 0.045));
          z = Math.max(z, 0.55 * Math.exp(-(((p - 0.83) / 0.014) ** 2)));
          const f = a / (Math.PI / 4) - Math.round(a / (Math.PI / 4));
          const ang = f * (Math.PI / 4), along = p * Math.cos(ang), across = Math.abs(p * Math.sin(ang));
          if (along > 0.1 && along < 0.66) {
            const w = 0.12 * Math.pow(Math.sin((Math.PI * (along - 0.1)) / 0.56), 0.7);
            if (across < w) z = Math.max(z, (0.45 + 0.35 * (1 - along)) * Math.sqrt(1 - (across / w) ** 2) - 0.18 * Math.exp(-((across / 0.012) ** 2)));
          }
          for (let n = 0; n < 7; n++) {
            const ca = (n * Math.PI) / 3, cr = n ? 0.075 : 0;
            z = Math.max(z, 0.8 * dome(Math.hypot(x - Math.cos(ca) * cr, y - Math.sin(ca) * cr), 0.05));
          }
        }
      }
      h[j * S + i] = z;
    }
  }
  const data = new Uint8Array(S * S * 4), k = 4;
  const at = (i, j) => h[Math.min(S - 1, Math.max(0, j)) * S + ((i + S) % S)];
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const dx = (at(i + 1, j) - at(i - 1, j)) * k, dy = (at(i, j + 1) - at(i, j - 1)) * k;
      const l = Math.hypot(dx, dy, 1), o = (j * S + i) * 4;
      data[o] = (0.5 - (dx / l) * 0.5) * 255;
      data[o + 1] = (0.5 - (dy / l) * 0.5) * 255;
      data[o + 2] = (0.5 + (0.5 / l)) * 255;
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, S, S);
  tex.wrapS = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function coinGeometry() {
  const SEG = detectQuality() === 'high' ? 36 : 24;
  const prof = [[0.8, -0.085], [0.845, -0.112], [0.94, -0.112], [1, -0.075], [1, 0.075], [0.94, 0.112], [0.845, 0.112], [0.8, 0.085]];
  const parts = [];
  for (let k = 0; k < prof.length - 1; k++) {
    const band = new THREE.LatheGeometry([new THREE.Vector2(...prof[k]), new THREE.Vector2(...prof[k + 1])], SEG).rotateX(Math.PI / 2);
    const uv = band.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      if (k === 3) uv.setXY(i, uv.getX(i), 0.012 + 0.02 * uv.getY(i));
      else uv.setXY(i, 0.03, 0.97);
    }
    parts.push(band);
  }
  const front = new THREE.CircleGeometry(0.8, SEG).translate(0, 0, 0.085);
  const back = new THREE.CircleGeometry(0.8, SEG).rotateY(Math.PI).translate(0, 0, -0.085);
  for (const [g, m] of [[front, 1], [back, -1]]) {
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + m * pos.getX(i) * 0.5625, 0.5 + pos.getY(i) * 0.5625);
  }
  return mergeGeometries([front, back, ...parts]);
}

function gemGeometry() {
  const R = 1.3, yG = 0.465, yT = yG + 0.5, yB = yG - 0.08, yC = yB - 1.35;
  const ring = (n, r, y, off = 0) => Array.from({ length: n }, (_, k) => {
    const a = ((k + off) / n) * Math.PI * 2;
    return V(Math.cos(a) * r, y, Math.sin(a) * r);
  });
  const T = ring(8, R * 0.58, yT, 0.5), G = ring(16, R, yG), B = ring(16, R, yB), P = ring(8, R * 0.5, yB - 0.75, 0.5);
  const top = V(0, yT, 0), cul = V(0, yC, 0), center = V(0, (yT + yC) / 2, 0);
  const tris = [];
  for (let k = 0; k < 8; k++) {
    const k1 = (k + 1) % 8, m1 = 2 * k + 1, m2 = (2 * k + 2) % 16, m3 = (2 * k + 3) % 16;
    tris.push([top, T[k], T[k1]], [T[k], G[m1], G[m2]], [T[k], G[m2], T[k1]], [T[k1], G[m2], G[m3]]);
    tris.push([P[k], B[m1], B[m2]], [P[k], B[m2], P[k1]], [P[k1], B[m2], B[m3]], [P[k], P[k1], cul]);
  }
  for (let m = 0; m < 16; m++) {
    const n = (m + 1) % 16;
    tris.push([G[m], G[n], B[n]], [G[m], B[n], B[m]]);
  }
  const pos = [], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), mid = new THREE.Vector3();
  for (const [a, b, c] of tris) {
    e1.subVectors(b, a).cross(e2.subVectors(c, a));
    mid.copy(a).add(b).add(c).divideScalar(3).sub(center);
    for (const p of e1.dot(mid) < 0 ? [a, c, b] : [a, b, c]) pos.push(p.x, p.y, p.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

function solid(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), p = new THREE.Vector3(), q = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    if (typeof color === 'function') {
      p.fromBufferAttribute(pos, i).add(q.fromBufferAttribute(pos, i + 1)).add(q.fromBufferAttribute(pos, i + 2)).divideScalar(3);
      c.set(color(p));
    } else c.set(color);
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function smooth(geo) {
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  const g = mergeVertices(geo);
  g.computeVertexNormals();
  return g;
}

function tube(a, b, r, color, seg = 8) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return solid(g, color);
}

function slab(points, depth, color) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(depth / 2, 0, 0);
  return solid(g, color);
}

function airfoil(chord, thick) {
  const s = new THREE.Shape(), c = chord, t = thick;
  s.moveTo(c / 2, 0);
  s.bezierCurveTo(c / 2, t * 0.55, c * 0.25, t * 0.6, -c * 0.05, t * 0.52);
  s.bezierCurveTo(-c * 0.3, t * 0.42, -c * 0.45, t * 0.1, -c / 2, 0);
  s.bezierCurveTo(-c * 0.3, -t * 0.12, -c * 0.05, -t * 0.32, c * 0.2, -t * 0.32);
  s.bezierCurveTo(c * 0.4, -t * 0.3, c / 2, -t * 0.2, c / 2, 0);
  return s;
}

function wing(span, chord, thick, taper, sweep, dihedral, color) {
  const g = new THREE.ExtrudeGeometry(airfoil(chord, thick), { depth: span, bevelEnabled: false, curveSegments: 5, steps: Math.round(span * 2) })
    .rotateY(-Math.PI / 2).translate(span / 2, 0, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), t = Math.abs(x) / (span / 2);
    pos.setXYZ(i, x, pos.getY(i) * (1 - taper * 0.8 * t) + dihedral * Math.abs(x), pos.getZ(i) * (1 - taper * t) - sweep * t);
  }
  g.deleteAttribute('uv');
  return solid(toCreasedNormals(g, 0.6), color);
}

function blurDisc(inner, outer, color, tip) {
  const g = new THREE.RingGeometry(inner, outer, 48, 4);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 4), c = new THREE.Color(color), ct = new THREE.Color(tip);
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i)) / outer, edge = r > 0.9;
    (edge ? ct : c).toArray(col, i * 4);
    col[i * 4 + 3] = 0.035 + 0.15 * r * r + (edge ? 0.12 : 0);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}

function tieredFir() {
  const tiers = [[0.08, 0.4, 0.96, 0.4], [0.3, 0.62, 0.73, 0.27], [0.52, 0.82, 0.5, 0.16], [0.72, 1, 0.29, 0]];
  const low = new THREE.Color('#1d4026'), high = new THREE.Color('#4b8a52'), c = new THREE.Color();
  const paint = (g, fn) => {
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) fn(pos.getY(i)).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const parts = tiers.map(([b, t, rb, rt], k) => paint(
    new THREE.CylinderGeometry(rt, rb, t - b, 7, 1).rotateY(k * 0.45).translate(0, (b + t) / 2, 0),
    (y) => c.copy(low).lerp(high, Math.min(1, ((y - b) / (t - b)) * 0.8 + k * 0.07)),
  ));
  const trunk = paint(new THREE.CylinderGeometry(0.05, 0.08, 0.2, 6).translate(0, 0.1, 0), () => c.set('#5b4029'));
  return mergeGeometries([trunk, ...parts]);
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const COIN_GEO = coinGeometry();
const COIN_NORMAL = coinNormalMap();
const DIAMOND_GEO = gemGeometry();
const TREE_GEO = tieredFir();
const SPIRE_GEO = new THREE.CylinderGeometry(0.45, 1, 1, 7).translate(0, 0.5, 0);
const RING_GEO = new THREE.TorusGeometry(1.9, 0.16, 8, 32);
const SPHERE = new THREE.SphereGeometry(1, 16, 10);

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
const M = {
  rock: std('#8a8178', { roughness: 1, flatShading: true }),
  rockDark: std('#6a625b', { roughness: 1, flatShading: true }),
  tree: std('#ffffff', { flatShading: true, vertexColors: true }),
  red: std('#d6262f', { roughness: 0.5 }),
  white: std('#f2f2f2', { roughness: 0.5 }),
  glass: std('#203040', { roughness: 0.15, metalness: 0.4 }),
  spire: std('#7b7169', { roughness: 1, flatShading: true }),
  cable: std('#1d2229', { roughness: 0.6 }),
  steel: std('#9aa3ad', { roughness: 0.4, metalness: 0.6 }),
};

const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.05, envMap: SKY_ENV, envMapIntensity: 0.6 });
const GLASS = new THREE.MeshStandardMaterial({ color: '#16222e', roughness: 0.05, metalness: 0.55, envMap: SKY_ENV, envMapIntensity: 1.3 });
const BLUR = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
const NO_SHADOW = new THREE.MeshDepthMaterial({ colorWrite: false, depthWrite: false });

const metal = (color, roughness, glow) => new THREE.MeshStandardMaterial({
  color, metalness: 1, roughness, envMap: SKY_ENV, envMapIntensity: 1.15, normalMap: COIN_NORMAL, emissive: color, emissiveIntensity: glow,
});

const POWER_MAT = metal('#c45cff', 0.22, 0.6);
POWER_MAT.metalness = 0.8;
const POWER_RING_MAT = new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.85 });

const COIN_MATS = {
  bronze: metal('#b4602f', 0.34, 0.12),
  silver: metal(COIN_TYPES.silver.color, 0.26, 0.08),
  gold: metal(COIN_TYPES.gold.color, 0.22, 0.12),
  diamond: new THREE.MeshPhysicalMaterial({
    color: COIN_TYPES.diamond.color, metalness: 0, roughness: 0.03, ior: 2.4, envMap: SKY_ENV, envMapIntensity: 1.8,
    emissive: COIN_TYPES.diamond.color, emissiveIntensity: 0.14, flatShading: true,
  }),
};

const COIN_SCALE = { bronze: 1, silver: 1.05, gold: 1.3, diamond: 1 };

export function createCoin(type, x, y, z) {
  const mesh = new THREE.Mesh(type === 'diamond' ? DIAMOND_GEO : COIN_GEO, COIN_MATS[type]);
  mesh.scale.setScalar(COIN_SCALE[type]);
  mesh.position.set(x, y, z);
  mesh.rotation.y = Math.random() * Math.PI;
  return { type, mesh, radius: 2.8 * COIN_SCALE[type], collected: false };
}

export function createPowerCoin(x, y, z) {
  const mesh = new THREE.Group();
  const coin = new THREE.Mesh(COIN_GEO, POWER_MAT);
  coin.scale.setScalar(1.6);
  const ring = new THREE.Mesh(RING_GEO, POWER_RING_MAT);
  mesh.add(coin, ring);
  mesh.position.set(x, y, z);
  return { type: 'power', mesh, ring, radius: 4.2, collected: false };
}

function instancedCones(geo, mat, items, sink) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  items.forEach((t, i) => {
    m.compose(p.set(t.x, t.y - sink, t.z), q, s.set(t.r, t.h, t.r));
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  const hide = (i) => {
    items[i].gone = true;
    m.makeScale(0, 0, 0);
    mesh.setMatrixAt(i, m);
    mesh.instanceMatrix.needsUpdate = true;
  };
  const find = (pos, r, taper) => {
    for (let i = 0; i < items.length; i++) {
      const t = items[i];
      if (t.gone) continue;
      const dy = pos.y - (t.y - sink);
      if (dy < 0 || dy > t.h) continue;
      const dx = pos.x - t.x, dz = pos.z - t.z;
      const rad = t.r * (1 - (dy / t.h) * taper) + r * 0.6;
      if (dx * dx + dz * dz < rad * rad) return i;
    }
    return -1;
  };
  return { mesh, hide, find };
}

export function createTrees(trees, centerZ) {
  const { mesh, hide, find } = instancedCones(TREE_GEO, M.tree, trees, 1);
  const tint = new THREE.Color();
  trees.forEach((t, i) => {
    const h = Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453, v = h - Math.floor(h);
    mesh.setColorAt(i, tint.setRGB(0.86 + v * 0.24, 0.9 + v * 0.16, 0.84 + (1 - v) * 0.14));
  });
  mesh.instanceColor.needsUpdate = true;
  return {
    kind: 'trees', object: mesh, span: 100,
    dispose: () => mesh.dispose(),
    getZ: () => centerZ,
    hit: (pos, r) => (find(pos, r, 1) >= 0 ? 'Baum erwischt' : null),
    smash(pos, r) {
      const i = find(pos, r, 1);
      if (i >= 0) hide(i);
      return true;
    },
  };
}

export function createSpires(spires, centerZ) {
  const { mesh, hide, find } = instancedCones(SPIRE_GEO, M.spire, spires, 2);
  return {
    kind: 'spires', object: mesh, span: 100,
    dispose: () => mesh.dispose(),
    getZ: () => centerZ,
    hit: (pos, r) => (find(pos, r, 0.55) >= 0 ? 'Felsnadel gerammt' : null),
    smash(pos, r) {
      const i = find(pos, r, 0.55);
      if (i >= 0) hide(i);
      return true;
    },
  };
}

export function createCableCar(terrain, z, alt, rand) {
  const g = new THREE.Group();
  const cx = terrain.centerX(z);
  const half = 95;
  const y = terrain.base(z) + alt;
  const cable = new THREE.Mesh(BOX, M.cable);
  cable.scale.set(half * 2, 0.35, 0.35);
  cable.position.set(cx, y, z);
  g.add(cable);
  for (let k = -4; k <= 4; k++) {
    const ball = new THREE.Mesh(SPHERE, k % 2 ? M.white : M.red);
    ball.scale.setScalar(0.9);
    ball.position.set(cx + k * 18, y, z);
    g.add(ball);
  }
  for (const side of [-1, 1]) {
    const px = cx + side * half;
    const ground = terrain.height(px, z);
    const mast = new THREE.Mesh(BOX, M.steel);
    mast.scale.set(1.6, y - ground + 6, 1.6);
    mast.position.set(px, (y + ground + 6) / 2, z);
    g.add(mast);
  }
  const gondola = new THREE.Group();
  const cabin = new THREE.Mesh(BOX, M.red);
  cabin.scale.set(4.2, 3.4, 3.2);
  cabin.position.y = -4.6;
  const pane = new THREE.Mesh(BOX, M.glass);
  pane.scale.set(4.3, 1.1, 2.4);
  pane.position.y = -4.1;
  const hanger = new THREE.Mesh(BOX, M.steel);
  hanger.scale.set(0.25, 2.8, 0.25);
  hanger.position.y = -1.6;
  gondola.add(cabin, pane, hanger);
  g.add(gondola);
  const phase = rand() * Math.PI * 2;
  const speed = 0.12 + rand() * 0.12;
  const gx = (t) => cx + Math.sin(t * speed + phase) * (half - 12);
  gondola.position.set(gx(0), y, z);
  return {
    kind: 'cable', object: g, span: 12,
    getZ: () => z,
    update(dt, t) {
      gondola.position.x = gx(t);
      gondola.rotation.z = Math.cos(t * speed + phase) * 0.06;
    },
    hit(p, r) {
      if (Math.abs(p.z - z) < 0.6 + r && Math.abs(p.y - y) < 0.7 + r && Math.abs(p.x - cx) < half) return 'Seilbahn-Kabel';
      const lx = p.x - gondola.position.x, ly = p.y - (y - 4.6), lz = p.z - z;
      if (Math.abs(lx) < 2.1 + r && Math.abs(ly) < 1.9 + r && Math.abs(lz) < 1.6 + r) return 'Gondel gerammt';
      return null;
    },
  };
}

function birdGeometry() {
  const BODY = '#191a1f', WING = '#1f2026', TIP = '#111216', BEAK = '#f0c21e';
  const flat = (pts, y, color) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2);
    return solid(g.translate(0, y, 0), color);
  };
  const tag = (g, side, outer) => {
    g.setAttribute('wing', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => (i % 2 ? outer : side)), 2));
    return g;
  };
  const body = new THREE.SphereGeometry(1, 12, 8);
  const bp = body.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const z = bp.getZ(i), k = z < 0 ? 1 + z * 0.55 : 1;
    bp.setXYZ(i, bp.getX(i) * 0.16 * k, bp.getY(i) * 0.14 * k, z * 0.52);
  }
  const parts = [
    tag(solid(smooth(body), BODY), 0, 0),
    tag(solid(new THREE.SphereGeometry(0.12, 10, 6).translate(0, 0.05, 0.5), BODY), 0, 0),
    tag(solid(new THREE.ConeGeometry(0.04, 0.17, 6).rotateX(Math.PI / 2).translate(0, 0.03, 0.66), BEAK), 0, 0),
    tag(flat([[-0.07, -0.36], [0.07, -0.36], [0.18, -0.82], [0, -0.76], [-0.18, -0.82]], 0.01, TIP), 0, 0),
  ];
  for (const s of [-1, 1]) {
    parts.push(tag(flat([[0.1 * s, 0.2], [0.75 * s, 0.24], [0.75 * s, -0.18], [0.1 * s, -0.2]], 0.02, WING), s, 0));
    parts.push(tag(flat([[0.75 * s, 0.24], [1.08 * s, 0.2], [1.0 * s, -0.17], [0.75 * s, -0.18]], 0.02, WING), s, 1));
    parts.push(tag(solid(new THREE.BoxGeometry(0.66, 0.075, 0.1).translate(0.43 * s, 0.03, 0.18), WING), s, 0));
    parts.push(tag(solid(new THREE.BoxGeometry(0.34, 0.05, 0.08).translate(0.92 * s, 0.025, 0.19), WING), s, 1));
    for (let f = 0; f < 5; f++) {
      const rx = 1.04 + f * 0.012, rz = 0.17 - f * 0.08, tx = 1.36 - f * 0.04, tz = 0.19 - f * 0.085;
      parts.push(tag(flat([[rx * s, rz + 0.045], [tx * s, tz + 0.012], [tx * s, tz - 0.012], [rx * s, rz - 0.045]], 0.02, f % 2 ? TIP : WING), s, 1));
    }
  }
  return mergeGeometries(parts);
}

const FLAP = { value: 0 };
const flapShader = (shader) => {
  shader.uniforms.flapTime = FLAP;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
attribute vec2 wing;
uniform float flapTime;
vec2 flapRot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  #ifdef USE_INSTANCING
    vec3 ip = instanceMatrix[3].xyz;
  #else
    vec3 ip = vec3(0.0);
  #endif
  float seed = fract(sin(dot(ip, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 6.2831;
  float ph = flapTime * 11.0 + seed;
  float amp = mix(0.2, 1.0, smoothstep(-0.35, 0.35, sin(flapTime * 0.7 + seed * 1.7)));
  if (wing.x != 0.0) {
    float s = wing.x;
    vec2 p = transformed.xy;
    if (wing.y > 0.5) p = flapRot(p - vec2(s * 0.75, 0.0), (sin(ph - 1.0) * 0.5 * amp - 0.05) * s) + vec2(s * 0.75, 0.0);
    p = flapRot(p - vec2(s * 0.1, 0.0), (sin(ph) * 0.7 * amp + 0.22) * s) + vec2(s * 0.1, 0.0);
    transformed.xy = p;
  }
  transformed.y -= sin(ph) * 0.03 * amp;
}`);
};

const BIRD_GEO = birdGeometry();
const BIRD_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.45, metalness: 0, envMap: SKY_ENV, envMapIntensity: 0.4,
});
BIRD_MAT.onBeforeCompile = flapShader;
BIRD_MAT.customProgramCacheKey = () => 'bird-flap';
const BIRD_DEPTH = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
BIRD_DEPTH.onBeforeCompile = flapShader;
BIRD_DEPTH.customProgramCacheKey = () => 'bird-flap-depth';

export function createBirdFlock(terrain, x, z, alt, count, rand) {
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(BIRD_GEO, BIRD_MAT, count);
  mesh.customDepthMaterial = BIRD_DEPTH;
  const birds = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), size = V(1.7, 1.7, 1.7);
  for (let i = 0; i < count; i++) {
    const pos = V((rand() - 0.5) * 16, (rand() - 0.5) * 6, (rand() - 0.5) * 14);
    const b = { pos, phase: rand() * 6 };
    birds.push(b);
    mesh.setMatrixAt(i, m.compose(pos, q.setFromEuler(e.set(0, Math.sin(b.phase * 3.1) * 0.12, Math.sin(b.phase * 2.3) * 0.15)), size));
  }
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
  const baseX = x, phase = rand() * 6, swing = 8 + rand() * 14;
  let bz = z;
  group.position.set(x, terrain.height(x, z) + alt, z);
  const tmp = new THREE.Vector3();
  return {
    kind: 'birds', object: group, span: 30,
    dispose: () => mesh.dispose(),
    getZ: () => bz,
    update(dt, t) {
      bz += 7 * dt;
      const gx = baseX + Math.sin(t * 0.6 + phase) * swing;
      group.position.set(gx, terrain.height(gx, bz) + alt + Math.sin(t * 1.3 + phase) * 1.5, bz);
      FLAP.value = t;
    },
    hit(p, r) {
      for (const b of birds) {
        tmp.copy(b.pos).add(group.position);
        if (tmp.distanceToSquared(p) < (1.9 + r) ** 2) return 'Vogelschwarm';
      }
      return null;
    },
  };
}

function helicopterGeometry() {
  const RED = '#c3121e', WHITE = '#f2f2ee', DARK = '#24282e', STEEL = '#5d6268', TIP = '#e6c41f';
  const cabin = (geo, grow) => {
    const pos = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const k = v.z < 0 ? 1 + 0.52 * v.z : 1;
      let px = v.x * 2.2 * k, py = v.y * 2.0 * k + (1 - k) * 0.7;
      if (py < -1.55) py = -1.55 + (py + 1.55) * 0.35;
      pos.setXYZ(i, px * grow, py * grow, v.z * 3.4 * grow);
    }
    return smooth(geo);
  };
  const body = mergeGeometries([
    solid(cabin(new THREE.SphereGeometry(1, 40, 24), 1), (p) => (p.y < -0.45 && p.y > -1.0 ? WHITE : RED)),
    solid(new THREE.SphereGeometry(1, 20, 12).scale(0.85, 0.55, 1.8).translate(0, 1.62, -0.9), RED),
    solid(new THREE.BoxGeometry(0.05, 0.25, 0.6).translate(0.8, 1.66, -0.5), DARK),
    solid(new THREE.BoxGeometry(0.05, 0.25, 0.6).translate(-0.8, 1.66, -0.5), DARK),
    solid(new THREE.CylinderGeometry(0.2, 0.24, 0.6, 12).rotateX(Math.PI / 2).translate(0, 1.72, -2.75), DARK),
    solid(new THREE.CylinderGeometry(0.14, 0.2, 0.9, 10).translate(0, 2.3, 0), STEEL),
    solid(new THREE.CylinderGeometry(0.22, 0.42, 7.2, 14).rotateX(-Math.PI / 2).translate(0, 0.6, -6.05), (p) => (p.z < -8.4 ? WHITE : RED)),
    slab([[-8.45, 0.6], [-9.3, 2.75], [-9.95, 2.75], [-9.75, 0.45]], 0.14, (p) => (p.y > 2.1 ? RED : WHITE)),
    slab([[-9.0, 0.45], [-9.55, -0.45], [-9.85, -0.45], [-9.75, 0.4]], 0.1, RED),
    solid(new THREE.BoxGeometry(2.6, 0.08, 0.6).translate(0, 0.62, -7.7), WHITE),
    solid(new THREE.BoxGeometry(0.05, 0.55, 0.55).translate(1.3, 0.62, -7.75), RED),
    solid(new THREE.BoxGeometry(0.05, 0.55, 0.55).translate(-1.3, 0.62, -7.75), RED),
    solid(new THREE.SphereGeometry(0.12, 8, 6).translate(0, 1.05, -3.2), RED),
    ...[-1, 1].flatMap((s) => [
      tube(V(s * 1.6, -2.4, -2.3), V(s * 1.6, -2.4, 2.1), 0.085, STEEL),
      tube(V(s * 1.6, -2.4, 2.1), V(s * 1.6, -2.05, 2.6), 0.085, STEEL),
      tube(V(s * 1.6, -2.4, 1.15), V(s * 0.85, -1.5, 1.15), 0.07, STEEL),
      tube(V(s * 1.6, -2.4, -1.15), V(s * 0.85, -1.5, -1.15), 0.07, STEEL),
    ]),
  ]);
  const glass = mergeGeometries([
    cabin(new THREE.SphereGeometry(1, 28, 12, Math.PI / 2 - 1.2, 2.4, 0.2 * Math.PI, 0.36 * Math.PI), 1.012),
    cabin(new THREE.SphereGeometry(1, 8, 6, Math.PI / 2 + 1.35, 0.55, 0.3 * Math.PI, 0.2 * Math.PI), 1.012),
    cabin(new THREE.SphereGeometry(1, 8, 6, Math.PI / 2 - 1.9, 0.55, 0.3 * Math.PI, 0.2 * Math.PI), 1.012),
  ]);
  const blade = (k) => {
    const g = new THREE.BoxGeometry(7.1, 0.07, 0.42, 8, 1, 1).translate(3.95, 0, 0);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) - 0.0025 * pos.getX(i) ** 2);
    return solid(g, (p) => (p.x > 6.75 ? TIP : DARK)).rotateY((k * Math.PI) / 2);
  };
  const rotor = mergeGeometries([
    ...[0, 1, 2, 3].map(blade),
    solid(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), DARK),
    solid(new THREE.CylinderGeometry(0.2, 0.2, 0.35, 10).translate(0, 0.25, 0), STEEL),
  ]);
  const tail = mergeGeometries([
    ...[0, 1].map((k) => solid(new THREE.BoxGeometry(0.06, 1.45, 0.26).translate(0, 0.78, 0), (p) => (p.y > 1.2 ? WHITE : DARK)).rotateX(k * Math.PI)),
    solid(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 10).rotateZ(Math.PI / 2), STEEL),
  ]);
  return { body, glass, rotor, tail, disc: blurDisc(0.45, 7.5, DARK, '#6e6a52').rotateX(-Math.PI / 2) };
}

function planeGeometry() {
  const WHITE = '#f3f4f6', BLUE = '#1f4fc4', RED = '#c8202c', DARK = '#262a30', GREY = '#c7ccd3', TIP = '#f0c21e';
  const prof = [[0.01, -8.7], [0.3, -8.55], [0.5, -7.4], [0.8, -5], [1.08, -2.5], [1.26, 0], [1.3, 2.6], [1.27, 5.2], [1.2, 7], [1.06, 8.35], [0.8, 8.95], [0.01, 9.05]];
  const fus = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 28).rotateX(Math.PI / 2);
  const fp = fus.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const t = THREE.MathUtils.clamp((-2.5 - fp.getZ(i)) / 6.2, 0, 1);
    fp.setY(i, fp.getY(i) + 0.45 * t * t * (3 - 2 * t));
  }
  const skin = (p) => {
    if (p.z > 8.55) return DARK;
    if (p.y > 0.75 && p.z > 5.4 && p.z < 8.2) return DARK;
    if (p.y > -0.2 && p.y < 0.18 && p.z < 8.3) return BLUE;
    if (p.y > -0.34 && p.y < -0.22 && p.z < 8.3) return RED;
    return p.y < -0.95 ? GREY : WHITE;
  };
  const body = mergeGeometries([
    solid(smooth(fus), skin),
    wing(20, 3.6, 0.38, 0.42, 0.35, 0.045, (p) => {
      const ax = Math.abs(p.x);
      if (ax > 9.45) return p.x > 0 ? RED : '#1f9e4a';
      return ax > 8.2 ? BLUE : WHITE;
    }).translate(0, -0.2, 1),
    wing(6.6, 1.9, 0.2, 0.4, 0.25, 0, (p) => (Math.abs(p.x) > 2.9 ? BLUE : WHITE)).translate(0, 0.45, -7.35),
    slab([[-5.7, 0.55], [-7.55, 3.2], [-8.5, 3.25], [-8.6, 0.45]], 0.24, WHITE),
    slab([[-7.03, 2.45], [-7.55, 3.2], [-8.5, 3.25], [-8.53, 2.45]], 0.26, RED),
    slab([[-6.45, 1.6], [-6.66, 1.9], [-8.56, 1.9], [-8.57, 1.6]], 0.26, BLUE),
    slab([[-4.2, 0.95], [-5.9, 1.5], [-5.9, 0.6]], 0.16, WHITE),
    slab([[-1.0, 1.2], [-1.5, 1.9], [-1.7, 1.9], [-1.4, 1.2]], 0.06, DARK),
    solid(new THREE.SphereGeometry(1, 12, 8).scale(0.5, 0.26, 0.7).translate(0, -1.0, 7.7), DARK),
    tube(V(1.12, 0.25, 7.8), V(1.32, 0.05, 7.2), 0.12, DARK),
    tube(V(-1.12, 0.25, 7.8), V(-1.32, 0.05, 7.2), 0.12, DARK),
  ]);
  const glass = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.8, 0.72, 2.2).translate(0, 0.92, 3.5);
  const prop = mergeGeometries([
    solid(new THREE.ConeGeometry(0.55, 1.25, 18).rotateX(Math.PI / 2).translate(0, 0, 0.3), RED),
    ...[0, 1, 2].map((k) => solid(new THREE.BoxGeometry(0.34, 2.0, 0.07).rotateY(0.35).translate(0, 1.12, 0), (p) => (p.y > 1.85 ? TIP : DARK))
      .rotateZ((k * Math.PI * 2) / 3)),
  ]);
  return { body, glass, prop, disc: blurDisc(0.5, 2.15, DARK, '#7a6a3a').translate(0, 0, 9.62) };
}

const HELI = helicopterGeometry();
const PLANE = planeGeometry();

const blurMesh = (geo) => {
  const m = new THREE.Mesh(geo, BLUR);
  m.customDepthMaterial = NO_SHADOW;
  return m;
};

export function createHelicopter(x, y, z, rand) {
  const g = new THREE.Group();
  const rotor = new THREE.Mesh(HELI.rotor, PAINT);
  rotor.position.y = 2.8;
  const tailRotor = new THREE.Mesh(HELI.tail, PAINT);
  tailRotor.position.set(0.5, 1.6, -9.2);
  const disc = blurMesh(HELI.disc);
  disc.position.y = 2.82;
  g.add(new THREE.Mesh(HELI.body, PAINT), new THREE.Mesh(HELI.glass, GLASS), rotor, tailRotor, disc);
  g.position.set(x, y, z);
  const phase = rand() * 6, swing = 8 + rand() * 12;
  return {
    kind: 'heli', object: g, span: 20,
    getZ: () => z,
    update(dt, t) {
      g.position.x = x + Math.sin(t * 0.35 + phase) * swing;
      g.position.y = y + Math.sin(t * 0.8 + phase) * 1.5;
      g.rotation.z = Math.cos(t * 0.35 + phase) * 0.08;
      rotor.rotation.y += dt * 22;
      tailRotor.rotation.x += dt * 30;
    },
    hit(p, r) {
      const lx = p.x - g.position.x, ly = p.y - g.position.y, lz = p.z - g.position.z;
      if ((lx / (2.4 + r)) ** 2 + (ly / (2.2 + r)) ** 2 + (lz / (3.6 + r)) ** 2 < 1) return 'Helikopter';
      if (Math.abs(lx) < 0.6 + r && Math.abs(ly - 0.6) < 0.6 + r && lz < -2.5 && lz > -10) return 'Helikopter-Heck';
      if (Math.abs(ly - 2.8) < 0.5 + r && lx * lx + lz * lz < 7.5 * 7.5) return 'Rotorblatt';
      return null;
    },
  };
}

export function createPlane(terrain, offsetX, z, alt, rand) {
  const g = new THREE.Group();
  const prop = new THREE.Mesh(PLANE.prop, PAINT);
  prop.position.set(0, 0, 9.4);
  g.add(new THREE.Mesh(PLANE.body, PAINT), new THREE.Mesh(PLANE.glass, GLASS), prop, blurMesh(PLANE.disc));

  let pz = z, active = false;
  const phase = rand() * 6;
  const place = (t) => {
    const px = terrain.centerX(pz) + offsetX + Math.sin(t * 0.5 + phase) * 6;
    g.position.set(px, terrain.base(pz) + 12 + alt, pz);
    g.rotation.z = Math.cos(t * 0.5 + phase) * 0.15;
  };
  place(0);
  return {
    kind: 'plane', object: g, span: 25,
    getZ: () => pz,
    update(dt, t, focus) {
      if (!active && focus && focus.z > pz && focus.z - pz < 650) active = true;
      if (active) pz += 42 * dt;
      place(t);
      prop.rotation.z += dt * 40;
    },
    hit(p, r) {
      const lx = p.x - g.position.x, ly = p.y - g.position.y, lz = p.z - g.position.z;
      if (Math.abs(lx) < 1.4 + r && Math.abs(ly) < 1.4 + r && Math.abs(lz) < 9 + r) return 'Flugzeug';
      if (Math.abs(lx) < 10 + r && Math.abs(ly) < 0.4 + r && Math.abs(lz - 1) < 1.8 + r) return 'Flugzeugflügel';
      if (lz < -5.5 && lz > -8.5 && ly > 0 && ly < 3.4 + r && Math.abs(lx) < 0.4 + r) return 'Leitwerk';
      return null;
    },
  };
}
