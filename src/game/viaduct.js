import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const clamp = THREE.MathUtils.clamp;
const TEX_METERS = 4;

function canvasTex(draw, size = 256) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawStone(ctx, s) {
  const rnd = seeded(17);
  ctx.fillStyle = '#5b544c';
  ctx.fillRect(0, 0, s, s);
  const rowH = s / 8;
  for (let row = 0; row < 8; row++) {
    let x = -rnd() * 40;
    while (x < s) {
      const w = 34 + rnd() * 46;
      const l = 0.82 + rnd() * 0.3;
      const base = [140 * l, 131 * l, 119 * l].map((v) => Math.round(clamp(v + (rnd() - 0.5) * 14, 0, 255)));
      ctx.fillStyle = `rgb(${base.join(',')})`;
      ctx.fillRect(x + 1.5, row * rowH + 1.5, w - 3, rowH - 3);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(x + 1.5, row * rowH + 1.5, w - 3, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x + 1.5, row * rowH + rowH - 5, w - 3, 3.5);
      x += w;
    }
  }
  for (let k = 0; k < 900; k++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
  }
  for (let k = 0; k < 10; k++) {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, 'rgba(40,45,30,0)');
    g.addColorStop(1, 'rgba(40,45,30,0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(rnd() * s, 0, 6 + rnd() * 14, s);
  }
}

function drawConcrete(ctx, s) {
  const rnd = seeded(29);
  ctx.fillStyle = '#b7b2a7';
  ctx.fillRect(0, 0, s, s);
  for (let k = 0; k < 60; k++) {
    ctx.fillStyle = `rgba(${rnd() < 0.5 ? '90,86,78' : '220,216,206'},${0.05 + rnd() * 0.08})`;
    ctx.beginPath();
    ctx.ellipse(rnd() * s, rnd() * s, 8 + rnd() * 30, 6 + rnd() * 20, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let k = 0; k < 18; k++) {
    const x = rnd() * s, w = 2 + rnd() * 6;
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, 'rgba(70,66,58,0.22)');
    g.addColorStop(1, 'rgba(70,66,58,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, s * (0.4 + rnd() * 0.6));
  }
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < s; y += s / 4) ctx.fillRect(0, y, s, 1.5);
}

let MATS = null;
function mats() {
  if (MATS) return MATS;
  MATS = {
    stone: new THREE.MeshStandardMaterial({ map: canvasTex(drawStone), roughness: 0.93 }),
    concrete: new THREE.MeshStandardMaterial({ map: canvasTex(drawConcrete), roughness: 0.88 }),
    detail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25 }),
    vehicle: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 }),
  };
  return MATS;
}

function flat(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.clearGroups();
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  g.computeVertexNormals();
  return g;
}

function worldUV(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / TEX_METERS;
    uv[i * 2 + 1] = v / TEX_METERS;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function colored(geo, color) {
  const g = flat(geo);
  const c = new THREE.Color(color);
  const arr = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < arr.length; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

const box = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0)
  .translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

function taperedPier(x, w, y0, y1, z0, z1, flare = 1.12) {
  const h = y1 - y0;
  const g = new THREE.CylinderGeometry(1, flare, h, 4, 1).rotateY(Math.PI / 4);
  g.scale((w / Math.SQRT2), 1, ((z1 - z0) / Math.SQRT2));
  return g.translate(x, y0 + h / 2, (z0 + z1) / 2);
}

function spandrel(xa, xb, springY, deckB, z0, depth) {
  const r = (xb - xa) / 2, xm = (xa + xb) / 2;
  const s = new THREE.Shape();
  s.moveTo(xa, springY);
  s.lineTo(xa, deckB);
  s.lineTo(xb, deckB);
  s.lineTo(xb, springY);
  s.absarc(xm, springY, r, 0, Math.PI, false);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, z0);
}

function archRing(xs1, xs2, yAt, thAt, z0, depth) {
  const n = 36, top = [], bottom = [];
  for (let i = 0; i <= n; i++) {
    const x = xs1 + ((xs2 - xs1) * i) / n;
    top.push([x, yAt(x) + thAt(x) / 2]);
    bottom.push([x, yAt(x) - thAt(x) / 2]);
  }
  const s = new THREE.Shape();
  s.moveTo(...top[0]);
  for (const p of top.slice(1)) s.lineTo(...p);
  for (const p of bottom.reverse()) s.lineTo(...p);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, z0);
}

let TRAIN = null;
function trainGeos() {
  if (TRAIN) return TRAIN;
  const red = '#c4102b', dark = '#1e252d', roof = '#cdd2d6', grey = '#2a2d31', white = '#f1f1f1';
  const car = (cab) => {
    const parts = [
      colored(box(-6.9, 6.9, 0.7, 3.25, -1.35, 1.35), red),
      colored(box(-6.4, 6.4, 1.95, 2.85, -1.39, 1.39), dark),
      colored(box(-6.7, 6.7, 3.25, 3.6, -1.15, 1.15), roof),
      colored(box(-6.95, 6.95, 1.25, 1.36, -1.37, 1.37), white),
      colored(box(-5.6, -3.4, 0.15, 0.75, -1.1, 1.1), grey),
      colored(box(3.4, 5.6, 0.15, 0.75, -1.1, 1.1), grey),
      colored(box(-2.9, -2.0, 0.75, 2.9, -1.4, 1.4), '#a00c24'),
      colored(box(2.0, 2.9, 0.75, 2.9, -1.4, 1.4), '#a00c24'),
    ];
    if (cab) {
      parts.push(
        colored(box(6.9, 7.7, 0.7, 2.6, -1.3, 1.3), red),
        colored(box(7.55, 7.75, 1.9, 2.75, -1.05, 1.05), dark),
        colored(box(7.7, 7.8, 1.0, 1.25, -1.0, -0.6), white),
        colored(box(7.7, 7.8, 1.0, 1.25, 0.6, 1.0), white),
        colored(new THREE.BoxGeometry(2.4, 0.07, 0.07).rotateZ(0.45).translate(-1.6, 4.05, 0), grey),
        colored(new THREE.BoxGeometry(2.4, 0.07, 0.07).rotateZ(-0.45).translate(-0.6, 4.05, 0), grey),
        colored(box(-2.6, 0.4, 4.5, 4.58, -0.5, 0.5), grey),
      );
    }
    return mergeGeometries(parts);
  };
  TRAIN = { car: car(false), cab: car(true), length: 14.6 };
  return TRAIN;
}

const CAR_COLORS = ['#d6262f', '#2b5fd9', '#f2f2f2', '#1d2633', '#ffb020', '#3f8a4f', '#8a8f98'];
let AUTO = null;
function autoGeos() {
  if (AUTO) return AUTO;
  AUTO = CAR_COLORS.map((color) => {
    const parts = [
      colored(box(-2.1, 2.1, 0.35, 1.05, -0.9, 0.9), color),
      colored(box(-1.2, 1.0, 1.05, 1.65, -0.8, 0.8), '#1e252d'),
      colored(box(-1.15, 0.95, 1.6, 1.7, -0.78, 0.78), color),
    ];
    for (const x of [-1.35, 1.35]) {
      for (const z of [-0.85, 0.85]) {
        parts.push(colored(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10).rotateX(Math.PI / 2).translate(x, 0.36, z), '#16181b'));
      }
    }
    parts.push(colored(box(2.08, 2.12, 0.6, 0.8, -0.7, -0.4), '#fff6cc'), colored(box(2.08, 2.12, 0.6, 0.8, 0.4, 0.7), '#fff6cc'));
    return mergeGeometries(parts);
  });
  return AUTO;
}

function catenary(xL, xR, deckT, z, w, parts) {
  const metal = '#3b4046';
  const side = z - w / 2 + 0.45;
  for (let x = xL + 6; x < xR - 4; x += 24) {
    parts.push(colored(box(x - 0.14, x + 0.14, deckT, deckT + 6.6, side - 0.14, side + 0.14), metal));
    parts.push(colored(box(x - 0.07, x + 0.07, deckT + 6.1, deckT + 6.25, side, z + 0.4), metal));
  }
  parts.push(colored(box(xL, xR, deckT + 5.55, deckT + 5.6, z - 0.03, z + 0.03), '#23272b'));
}

function rails(xL, xR, deckT, z, parts) {
  parts.push(colored(box(xL, xR, deckT, deckT + 0.12, z - 1.4, z + 1.4), '#5d574f'));
  for (const dz of [-0.72, 0.72]) parts.push(colored(box(xL, xR, deckT + 0.12, deckT + 0.27, z + dz - 0.06, z + dz + 0.06), '#7c828a'));
}

function makeTrain(rnd, xL, xR, deckT, z) {
  const g = trainGeos();
  const n = 3 + Math.floor(rnd() * 3);
  const dir = rnd() < 0.5 ? 1 : -1;
  const group = new THREE.Group();
  for (let k = 0; k < n; k++) {
    const m = new THREE.Mesh(k === 0 ? g.cab : g.car, mats().vehicle);
    m.position.x = -k * g.length;
    group.add(m);
  }
  group.rotation.y = dir === 1 ? 0 : Math.PI;
  group.position.set(0, deckT + 0.27, z);
  const len = n * g.length;
  const span = xR - xL + 2 * len + 80;
  const speed = 13 + rnd() * 6;
  let s = rnd() * span;
  const v = {
    object: group, alive: true, cause: 'Zug gerammt',
    update(dt) {
      s = (s + speed * dt) % span;
      const head = xL - len - 40 + s;
      group.position.x = dir === 1 ? head : xR + len + 40 - s;
    },
    hit(p, r) {
      if (!this.alive) return false;
      const head = group.position.x;
      const a = dir === 1 ? head - len + 7.3 : head - 7.7;
      const b = dir === 1 ? head + 7.7 : head + len - 7.3;
      return p.x > a - r && p.x < b + r && p.y > deckT - r && p.y < deckT + 4 + r && Math.abs(p.z - z) < 1.45 + r;
    },
  };
  v.update(0);
  return v;
}

function makeAuto(rnd, xL, xR, deckT, laneZ, dir) {
  const geos = autoGeos();
  const m = new THREE.Mesh(geos[Math.floor(rnd() * geos.length)], mats().vehicle);
  m.rotation.y = dir === 1 ? 0 : Math.PI;
  m.position.set(0, deckT, laneZ);
  const span = xR - xL + 60;
  const speed = 14 + rnd() * 8;
  let s = rnd() * span;
  const v = {
    object: m, alive: true, cause: 'Auto gerammt',
    update(dt) {
      s = (s + speed * dt) % span;
      m.position.x = dir === 1 ? xL - 30 + s : xR + 30 - s;
    },
    hit(p, r) {
      if (!this.alive) return false;
      return Math.abs(p.x - m.position.x) < 2.2 + r && p.y > deckT - r && p.y < deckT + 1.8 + r && Math.abs(p.z - laneZ) < 1 + r;
    },
  };
  v.update(0);
  return v;
}

function groundFn(T, z, w) {
  return (x) => Math.max(T.height(x, z - w / 2), T.height(x, z), T.height(x, z + w / 2));
}

function findEnd(gAt, x0, dir, level) {
  let x = x0;
  for (let k = 0; k < 260; k++) {
    x += dir;
    if (gAt(x) >= level) return x;
  }
  return x;
}

function stoneViaduct(T, z, cx, rnd, d, hard) {
  const w = 7;
  const z0 = z - w / 2, z1 = z + w / 2;
  const gAt = groundFn(T, z, w);
  const g0 = Math.max(gAt(cx - 5), gAt(cx), gAt(cx + 5));
  const span = clamp(19 - 5 * d - 2 * hard + rnd() * 3, 11, 22);
  const pier = 4.4;
  const springY = g0 + Math.max(4, 10 - 3 * d + rnd() * 3);
  const r = span / 2;
  const deckB = springY + r + 1.2, deckT = deckB + 1.5;
  const xL = findEnd(gAt, cx, -1, deckT) - 4, xR = findEnd(gAt, cx, 1, deckT) + 4;
  const step = span + pier;
  const parts = [];
  const bays = [];
  for (let k = -12; k <= 12; k++) {
    const bc = cx + k * step;
    if (bc + r < xL || bc - r > xR) continue;
    bays.push(bc);
    parts.push(spandrel(bc - r, bc + r, springY, deckB, z0, w));
  }
  const piers = [];
  for (const bc of bays) piers.push(bc - r - pier / 2, bc + r + pier / 2);
  const uniq = [...new Set(piers.map((x) => Math.round(x * 100) / 100))];
  for (const x of uniq) {
    const foot = Math.min(gAt(x - pier / 2), gAt(x + pier / 2)) - 4;
    parts.push(taperedPier(x, pier, Math.min(foot, springY - 1), deckB, z0 - 0.25, z1 + 0.25));
    parts.push(box(x - pier / 2 - 0.3, x + pier / 2 + 0.3, springY - 0.4, springY, z0 - 0.45, z1 + 0.45));
  }
  const leftEdge = Math.min(...uniq) - pier / 2, rightEdge = Math.max(...uniq) + pier / 2;
  const footL = Math.min(gAt(xL), gAt(leftEdge)) - 6, footR = Math.min(gAt(xR), gAt(rightEdge)) - 6;
  if (xL < leftEdge) parts.push(box(xL - 4, leftEdge, footL, deckB, z0, z1));
  if (xR > rightEdge) parts.push(box(rightEdge, xR + 4, footR, deckB, z0, z1));
  parts.push(box(xL - 4, xR + 4, deckB, deckT, z0 - 0.4, z1 + 0.4));
  parts.push(box(xL - 4, xR + 4, deckB - 0.35, deckB, z0 - 0.6, z1 + 0.6));
  for (const zz of [z0 - 0.4, z1 + 0.4]) parts.push(box(xL - 4, xR + 4, deckT, deckT + 1.0, zz - 0.25, zz + 0.25));
  const stone = worldUV(mergeGeometries(parts.map(flat)));
  const detail = [];
  rails(xL - 4, xR + 4, deckT, z, detail);
  catenary(xL - 4, xR + 4, deckT, z, w, detail);
  const crown = springY + r;
  const solid = (p, rad) => {
    if (p.x < xL - 4 || p.x > xR + 4) return false;
    if (p.y > deckB - rad) return p.y < deckT + 1.0 + rad;
    const k = Math.round((p.x - cx) / step);
    const dx = p.x - (cx + k * step);
    if (Math.abs(dx) > r - rad) return true;
    return p.y > springY + Math.sqrt(Math.max(0, r * r - dx * dx)) - rad;
  };
  return {
    g0, deckB, deckT, xL, xR, w, z0, z1,
    meshes: [new THREE.Mesh(stone, mats().stone), new THREE.Mesh(mergeGeometries(detail), mats().detail)],
    solid,
    coinY: g0 + (crown - g0) * 0.42,
  };
}

function concreteViaduct(T, z, cx, rnd, d) {
  const w = 6.6;
  const z0 = z - w / 2, z1 = z + w / 2;
  const gAt = groundFn(T, z, w);
  const g0 = Math.max(gAt(cx - 5), gAt(cx), gAt(cx + 5));
  const deckB = g0 + 22 + rnd() * 10 - 4 * d, deckT = deckB + 1.3;
  const springY = g0 + (deckB - g0) * 0.32;
  const xs1 = findEnd(gAt, cx, -1, springY) + 1.5, xs2 = findEnd(gAt, cx, 1, springY) - 1.5;
  const xm = (xs1 + xs2) / 2, half = (xs2 - xs1) / 2;
  const rise = deckB - 2.4 - springY;
  const yAt = (x) => springY + rise * (1 - ((x - xm) / half) ** 2);
  const thAt = (x) => 1.7 + 1.3 * ((x - xm) / half) ** 2;
  const xL = findEnd(gAt, cx, -1, deckT) - 4, xR = findEnd(gAt, cx, 1, deckT) + 4;
  const parts = [archRing(xs1 - 1, xs2 + 1, yAt, thAt, z0 + 0.5, w - 1)];
  parts.push(box(xs1 - 3, xs1 + 1.5, springY - 8, springY + 1.5, z0 + 0.2, z1 - 0.2));
  parts.push(box(xs2 - 1.5, xs2 + 3, springY - 8, springY + 1.5, z0 + 0.2, z1 - 0.2));
  const cols = [];
  for (let x = xL + 4; x <= xR - 3; x += 5.5) {
    const onArch = x > xs1 && x < xs2;
    const base = onArch ? yAt(x) + thAt(x) / 2 - 0.2 : gAt(x) - 4;
    if (deckB - base < 0.9) continue;
    const wide = onArch ? 0.95 : 1.7;
    cols.push({ x, base, half: wide / 2 });
    for (const zz of [z0 + 1.0, z1 - 1.0]) parts.push(box(x - wide / 2, x + wide / 2, base, deckB, zz - 0.55, zz + 0.55));
    if (deckB - base > 6) parts.push(box(x - wide / 2, x + wide / 2, base + (deckB - base) * 0.5 - 0.3, base + (deckB - base) * 0.5 + 0.3, z0 + 1.0, z1 - 1.0));
  }
  parts.push(box(xL - 4, xR + 4, deckB, deckT, z0, z1));
  parts.push(box(xL - 4, xR + 4, deckB - 0.6, deckB, z0 + 0.6, z1 - 0.6));
  const concrete = worldUV(mergeGeometries(parts.map(flat)));
  const solid = (p, rad) => {
    if (p.x < xL - 4 || p.x > xR + 4) return false;
    if (p.y > deckB - rad) return p.y < deckT + 1.0 + rad;
    if (p.x > xs1 - 1 && p.x < xs2 + 1 && Math.abs(p.y - yAt(p.x)) < thAt(p.x) / 2 + rad) return true;
    for (const c of cols) if (Math.abs(p.x - c.x) < c.half + rad && p.y > c.base - rad) return true;
    return false;
  };
  return {
    g0, deckB, deckT, xL, xR, w, z0, z1,
    meshes: [new THREE.Mesh(concrete, mats().concrete)],
    solid,
    coinY: g0 + (yAt(cx) - thAt(cx) / 2 - g0) * 0.42,
  };
}

export function createViaduct(T, z, rnd, { d = 0, hard = 0 } = {}) {
  const cx = T.centerX(z);
  const stone = rnd() < 0.45 + 0.35 * d;
  const v = stone ? stoneViaduct(T, z, cx, rnd, d, hard) : concreteViaduct(T, z, cx, rnd, d);
  const group = new THREE.Group();
  const owned = [...v.meshes];
  for (const m of v.meshes) group.add(m);
  const vehicles = [];
  const road = !stone && rnd() < 0.4;
  if (road) {
    const detail = [colored(box(v.xL - 4, v.xR + 4, v.deckT, v.deckT + 0.06, v.z0 + 0.3, v.z1 - 0.3), '#34373c')];
    for (let x = v.xL; x < v.xR; x += 6) detail.push(colored(box(x, x + 3, v.deckT + 0.06, v.deckT + 0.08, z - 0.08, z + 0.08), '#e8e6df'));
    for (const zz of [v.z0 + 0.25, v.z1 - 0.25]) {
      detail.push(colored(box(v.xL - 4, v.xR + 4, v.deckT + 0.6, v.deckT + 0.85, zz - 0.08, zz + 0.08), '#9aa3ad'));
      for (let x = v.xL; x < v.xR; x += 3) detail.push(colored(box(x - 0.06, x + 0.06, v.deckT, v.deckT + 0.8, zz - 0.06, zz + 0.06), '#7c828a'));
    }
    owned.push(new THREE.Mesh(mergeGeometries(detail), mats().detail));
    group.add(owned[owned.length - 1]);
    const n = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const dir = k % 2 ? 1 : -1;
      vehicles.push(makeAuto(rnd, v.xL, v.xR, v.deckT + 0.06, z + dir * 1.6, dir));
    }
  } else {
    if (!stone) {
      const detail = [];
      rails(v.xL - 4, v.xR + 4, v.deckT, z, detail);
      catenary(v.xL - 4, v.xR + 4, v.deckT, z, v.w, detail);
      for (const zz of [v.z0 + 0.1, v.z1 - 0.1]) detail.push(colored(box(v.xL - 4, v.xR + 4, v.deckT, v.deckT + 0.9, zz - 0.1, zz + 0.1), '#a7a297'));
      owned.push(new THREE.Mesh(mergeGeometries(detail), mats().detail));
      group.add(owned[owned.length - 1]);
    }
    vehicles.push(makeTrain(rnd, v.xL, v.xR, v.deckT, z));
  }
  for (const veh of vehicles) group.add(veh.object);

  const holes = [];
  const inHole = (p) => holes.some((h) => h.distanceToSquared(p) < 49);
  const spots = [];
  for (let k = 0; k < 5; k++) spots.push({ type: 'gold', x: cx, y: v.coinY, z: z + 12 - k * 6 });
  if (rnd() < 0.25) spots[2].type = 'diamond';
  const clear = [];
  for (let x = v.xL - 4; x <= v.xR + 4; x += 8) clear.push({ x, z, rad: v.w / 2 + 6 });

  const entity = {
    kind: 'arch', object: group, span: v.w / 2 + 4,
    opening: { zFront: v.z1, zBack: v.z0 },
    wasInside: false, passed: false,
    getZ: () => z,
    update(dt) { for (const veh of vehicles) veh.update(dt); },
    dispose() { for (const m of owned) m.geometry.dispose(); },
    hit(p, r) {
      for (const veh of vehicles) if (veh.hit(p, r)) return veh.cause;
      if (p.z > v.z1 + 0.8 + r || p.z < v.z0 - 0.8 - r) return null;
      if (inHole(p)) return null;
      return v.solid(p, r) ? 'Viadukt gerammt' : null;
    },
    smash(p, r) {
      const veh = vehicles.find((x) => x.hit(p, r));
      if (veh) {
        veh.alive = false;
        veh.object.visible = false;
      } else holes.push(p.clone());
      return true;
    },
    inside(p) {
      return p.z < v.z1 && p.z > v.z0 && p.y < v.deckB && p.x > v.xL && p.x < v.xR;
    },
  };
  return { entity, spots, clear };
}
