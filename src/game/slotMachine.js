import * as THREE from 'three';
import { SLOT_SYMBOLS } from '../shared/economy.js';
import { Stage3D } from './stage3d.js';

const FACES = 12;
const STEP = (Math.PI * 2) / FACES;
const CELL_W = 224, CELL_H = 112;
const APOTHEM = 0.46;
const FACE_H = 2 * APOTHEM * Math.tan(Math.PI / FACES);
const REEL_W = 0.49;
const REEL_X = [-0.52, 0, 0.52];
const WIN = { y: 0.2, hw: 0.78, hh: 0.39 };
const FRONT_Z = 0.78;
const REEL_Z = 0.74 - APOTHEM;
const SPEED = 22, BLUR_SPEED = 7;
const WINDUP = 0.18, WINDUP_S = 0.12, THUNK = 0.05;
const EASE_P = 0.45, EASE_N = 3, EASE_K = EASE_N / (1 - EASE_P + EASE_N * EASE_P);
const LEVER_REST = -0.12, LEVER_PULL = 1.75;
const BEZEL = 0.12;
const LEVER_AT = new THREE.Vector3(1.07, WIN.y - 0.06, 0.72);
const FRAME = { hw: WIN.hw + BEZEL + 0.03, hh: WIN.hh + BEZEL + 0.03 };
const AURA = { w: FRAME.hw * 2 + 0.4, h: FRAME.hh * 2 + 0.4 };
const PLAQUE_Y = WIN.y + WIN.hh + BEZEL / 2 + 0.055;
const BOX = new THREE.Box3(new THREE.Vector3(-1.1, -0.52, 0.6), new THREE.Vector3(1.22, 0.92, 0.84));
const VIEW_DIR = new THREE.Vector3(0, 0.02, 1).normalize();
const VIEW_TARGET = BOX.getCenter(new THREE.Vector3());
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const DISPLAY_FONT = '"Lilita One", "Rubik", sans-serif';
const MODE_SECONDS = { win: 2.4, lose: 1.4, jackpot: 7.5 };

const randomSymbol = () => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)];
const mod = (n, m) => ((n % m) + m) % m;
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (a, b) => a + Math.random() * (b - a);
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const reelEase = (u) => (u < EASE_P ? EASE_K * u
  : EASE_K * EASE_P + (1 - EASE_K * EASE_P) * (1 - (1 - (u - EASE_P) / (1 - EASE_P)) ** EASE_N));

function roundedRect(path, cx, cy, hw, hh, r) {
  path.moveTo(cx - hw + r, cy - hh);
  path.lineTo(cx + hw - r, cy - hh);
  path.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh + r);
  path.lineTo(cx + hw, cy + hh - r);
  path.quadraticCurveTo(cx + hw, cy + hh, cx + hw - r, cy + hh);
  path.lineTo(cx - hw + r, cy + hh);
  path.quadraticCurveTo(cx - hw, cy + hh, cx - hw, cy + hh - r);
  path.lineTo(cx - hw, cy - hh + r);
  path.quadraticCurveTo(cx - hw, cy - hh, cx - hw + r, cy - hh);
  return path;
}

function frameGeometry(outer, hole, depth, bevel) {
  const shape = roundedRect(new THREE.Shape(), ...outer);
  shape.holes.push(roundedRect(new THREE.Path(), ...hole));
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10,
  });
}

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const paint = () => { draw(cv.getContext('2d'), w, h); tex.needsUpdate = true; };
  paint();
  document.fonts?.load(`40px ${DISPLAY_FONT}`).then(paint, () => {});
  return tex;
}

function drawGlowFrame(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 16;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(12, 12, w - 24, h - 24, 14);
  ctx.stroke();
}

function drawShade(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(12, 4, 22, 0.72)');
  g.addColorStop(0.26, 'rgba(12, 4, 22, 0)');
  g.addColorStop(0.74, 'rgba(12, 4, 22, 0)');
  g.addColorStop(1, 'rgba(12, 4, 22, 0.72)');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const side = ctx.createLinearGradient(0, 0, w, 0);
  side.addColorStop(0, 'rgba(12, 4, 22, 0.35)');
  side.addColorStop(0.05, 'rgba(12, 4, 22, 0)');
  side.addColorStop(0.95, 'rgba(12, 4, 22, 0)');
  side.addColorStop(1, 'rgba(12, 4, 22, 0.35)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, w, h);
}

function drawSheen(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  for (const [x0, width, alpha] of [[0.12, 0.2, 0.12], [0.4, 0.06, 0.09]]) {
    const g = ctx.createLinearGradient(w * x0, 0, w * (x0 + width), h * 0.4);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w * x0, 0);
    ctx.lineTo(w * (x0 + width), 0);
    ctx.lineTo(w * (x0 + width - 0.2), h);
    ctx.lineTo(w * (x0 - 0.2), h);
    ctx.fill();
  }
}

function drawAura(ctx, w, h) {
  const u = w / AURA.w;
  const fw = FRAME.hw * 2 * u, fh = FRAME.hh * 2 * u;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 0.13 * u;
  ctx.shadowOffsetX = w * 2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect((w - fw) / 2 - w * 2, (h - fh) / 2, fw, fh, 0.16 * u);
  ctx.fill();
  ctx.restore();
  const hw = (WIN.hw + 0.01) * 2 * u, hh = (APOTHEM + 0.02) * 2 * u;
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillRect((w - hw) / 2, (h - hh) / 2, hw, hh);
  ctx.globalCompositeOperation = 'source-over';
}

function drawPlaque(ctx, w, h) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#8c1230');
  bg.addColorStop(1, '#3d0616');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255, 214, 120, 0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(7, 7, w - 14, h - 14);
  ctx.font = `${Math.round(h * 0.56)}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '4px';
  const gold = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.75);
  gold.addColorStop(0, '#fff3b8');
  gold.addColorStop(0.55, '#ffc83d');
  gold.addColorStop(1, '#d98a00');
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 4;
  ctx.fillStyle = gold;
  ctx.fillText('POWERUPS', w / 2, h * 0.54);
}

function drawCell(ctx, i, symbol) {
  const y = (FACES - 1 - i) * CELL_H;
  const g = ctx.createLinearGradient(0, y, 0, y + CELL_H);
  g.addColorStop(0, '#e9e1d2');
  g.addColorStop(0.5, '#fbf8f2');
  g.addColorStop(1, '#e9e1d2');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, CELL_W, CELL_H);
  ctx.fillStyle = 'rgba(42, 15, 85, 0.2)';
  ctx.fillRect(0, y, CELL_W, 2);
  ctx.fillStyle = '#c8921c';
  ctx.fillRect(0, y, 8, CELL_H);
  ctx.fillRect(CELL_W - 8, y, 8, CELL_H);
  ctx.save();
  ctx.font = `${Math.round(CELL_H * 0.8)}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(30, 10, 50, 0.45)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.fillText(symbol, CELL_W / 2, y + CELL_H * 0.55);
  ctx.restore();
}

export class SlotMachine extends Stage3D {
  constructor(canvas) {
    super(canvas, { fov: 18, environment: 0.75 });
    this.onPull = null;
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.mats = {
      gold: new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.24, metalness: 1 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.1, metalness: 1 }),
      dark: new THREE.MeshStandardMaterial({ color: '#12081f', roughness: 0.85 }),
      knob: new THREE.MeshPhysicalMaterial({ color: '#e0162b', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }),
    };
    this.buildLights();
    this.buildBezel();
    this.buildWindow();
    this.reels = REEL_X.map((x) => this.buildReel(x));
    this.buildLever();
    this.coins = [];
    this.pendingCoins = 0;
    this.coinClock = 0;
    this.time = 0;
    this.mode = 'idle';
    this.modeAt = 0;
    this.hitAt = [null, null, null];
    this.tenseReel = -1;
    this.pullT = null;
    this.shakeAmp = 0;
    this.wobbleT = null;
    this.distance = 8;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.bindPointer();
    this.placeCamera();
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight('#fff1e0', '#2a1040', 0.6));
    const key = new THREE.DirectionalLight('#ffffff', 1.3);
    key.position.set(2, 3, 5);
    this.scene.add(key);
    const pink = new THREE.PointLight('#ff3fd0', 9, 7);
    pink.position.set(-2.2, 1.2, 0.2);
    this.scene.add(pink);
    const cyan = new THREE.PointLight('#3fe0ff', 4, 7);
    cyan.position.set(2.4, -0.4, 0.8);
    this.scene.add(cyan);
    const rim = new THREE.DirectionalLight('#ffd9a0', 2.6);
    rim.position.set(-1.2, 2.6, -3);
    this.scene.add(rim);
  }

  add(geometry, material, x = 0, y = 0, z = 0, parent = this.root) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  buildBezel() {
    this.bezelMat = new THREE.MeshStandardMaterial({ color: '#e9b949', roughness: 0.2, metalness: 1, emissive: '#ffb020', emissiveIntensity: 0 });
    const bead = new THREE.MeshStandardMaterial({ color: '#fff0b8', roughness: 0.12, metalness: 1 });
    const bezel = frameGeometry(
      [0, WIN.y, WIN.hw + BEZEL, WIN.hh + BEZEL, 0.14],
      [0, WIN.y, WIN.hw + 0.03, WIN.hh + 0.03, 0.07],
      0.08, 0.03,
    );
    this.add(bezel, this.bezelMat, 0, 0, FRONT_Z - 0.11);
    this.add(frameGeometry([0, WIN.y, WIN.hw + 0.05, WIN.hh + 0.05, 0.085], [0, WIN.y, WIN.hw + 0.032, WIN.hh + 0.032, 0.072], 0.008, 0.006), bead, 0, 0, FRONT_Z - 0.004);
    const lip = frameGeometry([0, WIN.y, WIN.hw + 0.035, WIN.hh + 0.035, 0.075], [0, WIN.y, WIN.hw, WIN.hh, 0.06], 0.02, 0.008);
    this.add(lip, this.mats.dark, 0, 0, FRONT_Z - 0.03);

    const plaque = new THREE.ExtrudeGeometry(roundedRect(new THREE.Shape(), 0, PLAQUE_Y, 0.37, 0.085, 0.06), {
      depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 10,
    });
    this.add(plaque, bead, 0, 0, FRONT_Z - 0.005);
    const face = new THREE.MeshBasicMaterial({ map: canvasTexture(512, 112, drawPlaque), toneMapped: false });
    this.add(new THREE.PlaneGeometry(0.66, 0.145), face, 0, PLAQUE_Y, FRONT_Z + 0.032);

    this.gemMat = new THREE.MeshPhysicalMaterial({ color: '#d0102a', roughness: 0.06, clearcoat: 1, emissive: '#ff1a3a', emissiveIntensity: 0.12 });
    const gem = new THREE.OctahedronGeometry(0.045, 1).scale(1, 1, 0.6);
    const setting = new THREE.TorusGeometry(0.05, 0.011, 10, 32);
    for (const sx of [-1, 1]) {
      const x = sx * (WIN.hw + 0.09);
      this.add(gem, this.gemMat, x, WIN.y, FRONT_Z + 0.012);
      this.add(setting, bead, x, WIN.y, FRONT_Z + 0.004);
    }

    const auraTex = canvasTexture(512, Math.round(512 * AURA.h / AURA.w), drawAura);
    const glowPlane = (z, material) => {
      const m = this.add(new THREE.PlaneGeometry(AURA.w, AURA.h), material, 0, WIN.y, z);
      m.raycast = () => {};
      return m;
    };
    const shadow = glowPlane(0.58, new THREE.MeshBasicMaterial({ map: auraTex, color: '#3a2200', transparent: true, opacity: 0.3, depthWrite: false }));
    shadow.position.y -= 0.07;
    this.auraMat = new THREE.MeshBasicMaterial({ map: auraTex, color: '#ffc83d', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    this.aura = glowPlane(0.62, this.auraMat);
    this.aura.visible = false;
    this.gold = new THREE.Color('#ffc83d');
    this.pink = new THREE.Color('#ff4d6d');
  }

  buildWindow() {
    const winW = WIN.hw * 2, winH = WIN.hh * 2;
    this.add(new THREE.PlaneGeometry(winW + 0.1, winH + 0.1), this.mats.dark, 0, WIN.y, 0.505);
    const divider = new THREE.MeshStandardMaterial({ color: '#160a1f', roughness: 0.35, metalness: 0.6 });
    for (const x of [-0.26, 0.26]) this.add(new THREE.BoxGeometry(0.05, winH, 0.06), divider, x, WIN.y, 0.73);
    const overlay = (map, z, order, extra = {}) => {
      const m = this.add(new THREE.PlaneGeometry(winW, winH), new THREE.MeshBasicMaterial({
        map, transparent: true, depthWrite: false, toneMapped: false, ...extra,
      }), 0, WIN.y, z);
      m.renderOrder = order;
      m.raycast = () => {};
      return m;
    };
    overlay(canvasTexture(64, 128, drawShade), 0.752, 1);
    overlay(canvasTexture(256, 128, drawSheen), 0.77, 4, { blending: THREE.AdditiveBlending });
    const frameTex = canvasTexture(128, 256, drawGlowFrame);
    this.frames = REEL_X.map((x) => {
      const m = this.add(new THREE.PlaneGeometry(REEL_W + 0.03, winH), new THREE.MeshBasicMaterial({
        map: frameTex, color: '#ffc83d', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }), x, WIN.y, 0.758);
      m.renderOrder = 3;
      m.visible = false;
      m.raycast = () => {};
      return m;
    });
  }

  buildReel(x) {
    const canvas = document.createElement('canvas');
    canvas.width = CELL_W;
    canvas.height = CELL_H * FACES;
    const blur = document.createElement('canvas');
    blur.width = CELL_W;
    blur.height = CELL_H * FACES;
    const tex = new THREE.CanvasTexture(canvas);
    const blurTex = new THREE.CanvasTexture(blur);
    for (const t of [tex, blurTex]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
    }
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    const group = new THREE.Group();
    group.position.set(x, WIN.y, REEL_Z);
    this.root.add(group);
    const faces = [];
    for (let i = 0; i < FACES; i++) {
      const geo = new THREE.PlaneGeometry(REEL_W, FACE_H + 0.002);
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setY(k, (i + uv.getY(k)) / FACES);
      const pivot = new THREE.Group();
      pivot.rotation.x = -i * STEP;
      group.add(pivot);
      faces.push(this.add(geo, mat, 0, 0, APOTHEM, pivot));
    }
    const reel = { group, faces, canvas, blur, tex, blurTex, mat, angle: 0, spin: null, symbols: Array.from({ length: FACES }, randomSymbol) };
    this.paint(reel);
    document.fonts?.ready.then(() => this.paint(reel));
    return reel;
  }

  paint(reel) {
    const ctx = reel.canvas.getContext('2d');
    reel.symbols.forEach((s, i) => drawCell(ctx, i, s));
    const b = reel.blur.getContext('2d');
    b.globalAlpha = 1;
    b.fillStyle = '#ffffff';
    b.fillRect(0, 0, reel.blur.width, reel.blur.height);
    for (let k = 0; k < 7; k++) {
      b.globalAlpha = 1 / (k + 1);
      b.drawImage(reel.canvas, 0, (k - 3) * 9);
    }
    b.globalAlpha = 1;
    reel.tex.needsUpdate = true;
    reel.blurTex.needsUpdate = true;
  }

  buildLever() {
    const { x, y, z } = LEVER_AT;
    const axleStart = FRAME.hw - 0.02;
    this.add(new THREE.CylinderGeometry(0.034, 0.034, x - axleStart, 20).rotateZ(Math.PI / 2), this.mats.chrome, (x + axleStart) / 2, y, z);
    this.add(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 32).rotateZ(Math.PI / 2), this.bezelMat, x, y, z);
    this.add(new THREE.TorusGeometry(0.085, 0.012, 10, 36).rotateY(Math.PI / 2), this.mats.chrome, x + 0.032, y, z);
    this.lever = new THREE.Group();
    this.lever.position.set(x + 0.035, y, z);
    this.lever.rotation.x = LEVER_REST;
    this.root.add(this.lever);
    this.add(new THREE.CylinderGeometry(0.022, 0.026, 0.58, 16), this.mats.chrome, 0, 0.29, 0, this.lever);
    this.add(new THREE.SphereGeometry(0.085, 28, 20), this.mats.knob, 0, 0.62, 0, this.lever);
  }


  bindPointer() {
    const hits = (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      return this.raycaster.intersectObject(this.root, true).length > 0;
    };
    this.canvas.addEventListener('pointerdown', (e) => { if (hits(e)) this.onPull?.(); });
    this.canvas.addEventListener('pointermove', (e) => {
      this.canvas.style.cursor = hits(e) ? 'pointer' : '';
    });
  }

  onResize() {
    let lo = 1, hi = 40;
    const p = new THREE.Vector3();
    const corners = [];
    for (const x of [BOX.min.x, BOX.max.x]) for (const y of [BOX.min.y, BOX.max.y]) for (const z of [BOX.min.z, BOX.max.z]) corners.push(new THREE.Vector3(x, y, z));
    for (let i = 0; i < 24; i++) {
      this.distance = (lo + hi) / 2;
      this.placeCamera(true);
      const fits = corners.every((c) => {
        p.copy(c).project(this.camera);
        return Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.97;
      });
      if (fits) hi = this.distance;
      else lo = this.distance;
    }
    this.distance = hi;
    this.placeCamera();
  }

  placeCamera(base = false) {
    const target = VIEW_TARGET;
    this.camera.position.copy(VIEW_DIR).multiplyScalar(this.distance).add(target);
    if (!base && this.shakeAmp > 0.001) {
      this.camera.position.x += rand(-1, 1) * this.shakeAmp;
      this.camera.position.y += rand(-1, 1) * this.shakeAmp;
    }
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
  }

  setMode(mode) {
    this.mode = mode;
    this.modeAt = this.time;
    if (mode !== 'tense') this.tenseReel = -1;
    if (mode === 'lose' && !reducedMotion()) this.wobbleT = 0;
  }

  tense(reel) {
    this.setMode('tense');
    this.tenseReel = reel;
  }

  hit(mask) {
    mask.forEach((on, i) => { if (on) this.hitAt[i] = this.time; });
  }

  pull() {
    this.pullT = 0;
  }

  shake(amount) {
    if (!reducedMotion()) this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  coinBurst(count) {
    if (!reducedMotion()) this.pendingCoins += count;
  }

  spinReels(finals, durations, tease) {
    const reduced = reducedMotion();
    return this.reels.map((r, i) => {
      const front = mod(Math.round(r.angle / STEP), FACES);
      const target = (front + FACES / 2) % FACES;
      for (let k = 3; k <= FACES - 3; k++) r.symbols[(front + k) % FACES] = randomSymbol();
      r.symbols[target] = finals[i];
      if (i === finals.length - 1 && tease) r.symbols[(target + FACES - 1) % FACES] = tease;
      this.paint(r);
      const from = front * STEP;
      const dur = durations[i] / 1000;
      const want = reduced ? Math.PI * 3 : (SPEED * dur) / EASE_K;
      let to = target * STEP;
      while (to - from < want) to += Math.PI * 2;
      r.angle = from;
      this.hitAt[i] = null;
      return new Promise((resolve) => {
        r.spin = { t: 0, from, to, dur, resolve, reduced, landed: false, landT: 0 };
      });
    });
  }

  settle() {
    for (const r of this.reels) {
      const s = r.spin;
      if (!s) continue;
      r.spin = null;
      r.angle = mod(s.to, Math.PI * 2);
      r.group.rotation.x = r.angle;
      r.mat.map = r.tex;
      if (!s.landed) s.resolve();
    }
    this.pendingCoins = 0;
    for (const c of this.coins) c.visible = false;
    this.setMode('idle');
  }

  update(dt) {
    this.time += dt;
    this.updateReels(dt);
    this.updateMode();
    this.updateFrames();
    this.updateLever(dt);
    this.updateCoins(dt);
    this.shakeAmp *= Math.exp(-dt * 5);
    if (this.wobbleT !== null) {
      this.wobbleT += dt;
      this.root.position.x = Math.sin(this.wobbleT * 38) * 0.025 * Math.max(0, 1 - this.wobbleT / 0.45);
      if (this.wobbleT > 0.45) { this.wobbleT = null; this.root.position.x = 0; }
    }
    this.placeCamera();
  }

  updateReels(dt) {
    for (const r of this.reels) {
      const s = r.spin;
      const prev = r.angle;
      if (s) {
        s.t += dt;
        const windup = s.reduced ? 0 : WINDUP_S;
        if (s.landed) {
          s.landT += dt;
          r.angle = s.to + (s.reduced ? 0 : THUNK * Math.exp(-s.landT * 16) * Math.sin(s.landT * 42));
          if (s.landT > 0.4) {
            r.spin = null;
            r.angle = mod(s.to, Math.PI * 2);
          }
        } else if (s.t < windup) {
          r.angle = s.from - WINDUP * Math.sin((s.t / windup) * Math.PI / 2);
        } else {
          const u = Math.min(1, (s.t - windup) / (s.dur - windup));
          r.angle = lerp(s.from - (windup ? WINDUP : 0), s.to, reelEase(u));
          if (u >= 1) {
            s.landed = true;
            s.resolve();
          }
        }
      }
      const speed = s && !s.landed ? Math.abs(r.angle - prev) / Math.max(dt, 1e-3) : 0;
      const map = speed > BLUR_SPEED ? r.blurTex : r.tex;
      if (r.mat.map !== map) r.mat.map = map;
      r.group.rotation.x = r.angle;
    }
  }

  updateMode() {
    const t = this.time;
    if (MODE_SECONDS[this.mode] && t - this.modeAt > MODE_SECONDS[this.mode]) this.setMode('idle');
    const still = reducedMotion();
    const wave = (speed) => (still ? 1 : 0.5 + 0.5 * Math.sin(t * speed));
    let opacity = 0;
    if (this.mode === 'jackpot') {
      this.auraMat.color.copy(this.gold).lerp(this.pink, still ? 0 : 0.5 + 0.5 * Math.sin(t * 4));
      opacity = 0.6 + 0.35 * wave(9);
    } else if (this.mode === 'win') {
      this.auraMat.color.copy(this.gold);
      opacity = 0.45 + 0.35 * wave(7);
    } else if (this.mode === 'tense') {
      this.auraMat.color.set('#ff3b3b');
      opacity = 0.3 + 0.4 * wave(8);
    }
    this.auraMat.opacity += (opacity - this.auraMat.opacity) * 0.25;
    this.aura.visible = this.auraMat.opacity > 0.01;
    const lit = this.mode === 'win' || this.mode === 'jackpot';
    this.gemMat.emissiveIntensity = lit ? 0.5 + 0.6 * wave(10) : this.mode === 'spinning' || this.mode === 'tense' ? 0.35 : 0.12;
    this.bezelMat.emissiveIntensity = this.mode === 'jackpot' ? 0.18 * wave(9) : 0;
  }

  updateFrames() {
    const t = this.time;
    this.frames.forEach((f, i) => {
      const r = this.reels[i];
      const face = r.faces[mod(Math.round(r.angle / STEP), FACES)];
      let opacity = 0, pop = 0;
      if (this.tenseReel === i) {
        f.material.color.set('#ff4d4d');
        opacity = 0.65 + 0.35 * Math.sin(t * 12);
      } else if (this.hitAt[i] !== null) {
        const ht = t - this.hitAt[i];
        if (ht < 1.6) {
          f.material.color.set('#ffc83d');
          opacity = 1;
          pop = reducedMotion() ? 0 : Math.abs(Math.sin((ht / 1.6) * Math.PI * 3)) * (1 - ht / 1.6);
        } else {
          this.hitAt[i] = null;
        }
      }
      f.visible = opacity > 0;
      f.material.opacity = opacity;
      for (const m of r.faces) {
        const p = m === face ? pop : 0;
        m.scale.setScalar(1 + p * 0.07);
        m.position.z = APOTHEM + p * 0.008;
      }
    });
  }

  updateLever(dt) {
    if (this.pullT !== null) {
      this.pullT += dt;
      const t = this.pullT;
      if (t < 0.2) {
        const u = t / 0.2;
        this.lever.rotation.x = lerp(LEVER_REST, LEVER_PULL, u * u);
      } else {
        const t2 = t - 0.2;
        this.lever.rotation.x = LEVER_REST + (LEVER_PULL - LEVER_REST) * Math.exp(-t2 * 6) * Math.cos(t2 * 9);
        if (t2 > 1.2) { this.pullT = null; this.lever.rotation.x = LEVER_REST; }
      }
    }
  }

  updateCoins(dt) {
    this.coinClock += dt;
    while (this.pendingCoins > 0 && this.coinClock > 0.03) {
      this.coinClock -= 0.03;
      this.pendingCoins--;
      this.spawnCoin();
    }
    if (this.pendingCoins <= 0) this.coinClock = 0;
    for (const c of this.coins) {
      if (!c.visible) continue;
      const d = c.userData;
      d.v.y -= 9 * dt;
      c.position.addScaledVector(d.v, dt);
      c.rotation.x += d.spin.x * dt;
      c.rotation.y += d.spin.y * dt;
      d.life += dt;
      if (c.position.y < -1.4 || d.life > 2.6) c.visible = false;
    }
  }

  spawnCoin() {
    let c = this.coins.find((x) => !x.visible);
    if (!c) {
      if (this.coins.length >= 90) return;
      this.coinGeo ??= new THREE.CylinderGeometry(0.075, 0.075, 0.018, 24).rotateX(Math.PI / 2);
      c = new THREE.Mesh(this.coinGeo, this.mats.gold);
      this.scene.add(c);
      this.coins.push(c);
    }
    c.visible = true;
    c.position.set(rand(-0.6, 0.6), WIN.y + rand(-0.25, 0.15), 0.86);
    c.rotation.set(rand(0, 6), rand(0, 6), 0);
    c.userData = {
      v: new THREE.Vector3(rand(-1.8, 1.8), rand(1.6, 3.2), rand(0.1, 0.5)),
      spin: { x: rand(6, 14), y: rand(-8, 8) },
      life: 0,
    };
  }
}
