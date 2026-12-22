import * as THREE from 'three';
import { ROULETTE } from '../shared/economy.js';
import { Stage3D, radialTexture } from './stage3d.js';

const N = ROULETTE.wheel.length;
const STEP = (Math.PI * 2) / N;
const RED = new Set(ROULETTE.red);
const COLORS = { red: '#c8102e', black: '#15151a', green: '#0f8a3c' };
const TRACK_R = 1.07, TRACK_Y = 0.11, POCKET_R = 0.71, POCKET_Y = 0.045;
const SPIN_S = 5.2, SETTLE_S = 0.4;
const IDLE_SPEED = 0.35, SPIN_SPEED = 1.5;
const VIEW_TARGET = new THREE.Vector3(0, -0.12, 0.16);
const VIEW_DIR = new THREE.Vector3(0, 2.87, 2.54).normalize();
const BOX = new THREE.Box3(new THREE.Vector3(-1.3, -0.17, -1.3), new THREE.Vector3(1.3, 0.5, 1.3));

const colorOf = (n) => (n === 0 ? COLORS.green : RED.has(n) ? COLORS.red : COLORS.black);
const easeOut = (u) => 1 - (1 - u) ** 3;
const lerp = (a, b, k) => a + (b - a) * k;

function drawFace(canvas) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width, c = size / 2, unit = c / 0.98;
  ctx.clearRect(0, 0, size, size);
  ROULETTE.wheel.forEach((n, i) => {
    const a = i * STEP;
    for (const [r0, r1, shade] of [[0.58, 0.82, 0.72], [0.82, 0.98, 1]]) {
      ctx.beginPath();
      ctx.arc(c, c, r1 * unit, a - STEP / 2, a + STEP / 2);
      ctx.arc(c, c, r0 * unit, a + STEP / 2, a - STEP / 2, true);
      ctx.closePath();
      ctx.fillStyle = colorOf(n);
      ctx.filter = `brightness(${shade})`;
      ctx.fill();
      ctx.filter = 'none';
    }
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = '#fff6dc';
    ctx.font = `${Math.round(unit * 0.085)}px "Lilita One", "Rubik", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), 0, -0.9 * unit);
    ctx.restore();
  });
  ctx.strokeStyle = '#e8c15a';
  ctx.lineWidth = unit * 0.012;
  for (const r of [0.58, 0.82, 0.975]) {
    ctx.beginPath();
    ctx.arc(c, c, r * unit, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < N; i++) {
    const a = i * STEP + STEP / 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 0.82 * unit, c + Math.sin(a) * 0.82 * unit);
    ctx.lineTo(c + Math.cos(a) * 0.975 * unit, c + Math.sin(a) * 0.975 * unit);
    ctx.stroke();
  }
}

export class RouletteWheel extends Stage3D {
  constructor(canvas) {
    super(canvas, { fov: 30 });
    this.placeCamera(3.83);

    this.scene.add(new THREE.HemisphereLight('#fff4dd', '#3a2010', 1.4));
    const key = new THREE.DirectionalLight('#ffffff', 2.2);
    key.position.set(-1.5, 3, 2);
    this.scene.add(key);
    const warm = new THREE.PointLight('#ffcc66', 6, 6);
    warm.position.set(1.4, 1.4, -0.6);
    this.scene.add(warm);

    this.buildBowl();
    this.buildRotor();
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 24, 16),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0.05 }),
    );
    this.scene.add(this.ball);

    this.rotorAngle = 0;
    this.speed = IDLE_SPEED;
    this.spinState = null;
    this.ballRel = 0;
    this.ballMode = 'track';
    this.trackAngle = 0;
    this.placeBall();
    this.onTick = null;
  }

  buildBowl() {
    const wood = new THREE.MeshStandardMaterial({ color: '#5a2b10', roughness: 0.32, metalness: 0.05, side: THREE.DoubleSide });
    const track = new THREE.MeshStandardMaterial({ color: '#7a3d17', roughness: 0.25, metalness: 0.05, side: THREE.DoubleSide });
    const gold = new THREE.MeshStandardMaterial({ color: '#e8b84a', roughness: 0.25, metalness: 0.9 });
    const trackProfile = [[0.985, 0.035], [1.03, 0.07], [1.1, 0.12], [1.15, 0.15]].map(([x, y]) => new THREE.Vector2(x, y));
    this.scene.add(new THREE.Mesh(new THREE.LatheGeometry(trackProfile, 96), track));
    const outer = [[1.15, 0.15], [1.2, 0.17], [1.25, 0.15], [1.28, 0.06], [1.27, -0.14], [0.98, -0.16]].map(([x, y]) => new THREE.Vector2(x, y));
    this.scene.add(new THREE.Mesh(new THREE.LatheGeometry(outer, 96), wood));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.018, 10, 128).rotateX(Math.PI / 2), gold);
    rim.position.y = 0.172;
    this.scene.add(rim);
    const diamond = new THREE.OctahedronGeometry(0.035, 0).scale(1.6, 0.6, 0.8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const d = new THREE.Mesh(diamond, gold);
      d.position.set(Math.cos(a) * 1.085, 0.108, Math.sin(a) * 1.085);
      d.rotation.y = -a;
      this.scene.add(d);
    }
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.55, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: radialTexture([[0, 'rgba(0,0,0,0.55)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false }),
    );
    shadow.position.y = -0.17;
    this.scene.add(shadow);
  }

  buildRotor() {
    this.rotor = new THREE.Group();
    this.scene.add(this.rotor);
    const face = document.createElement('canvas');
    face.width = face.height = 1024;
    drawFace(face);
    this.faceTexture = new THREE.CanvasTexture(face);
    this.faceTexture.colorSpace = THREE.SRGBColorSpace;
    this.faceTexture.anisotropy = 4;
    document.fonts?.ready.then(() => { drawFace(face); this.faceTexture.needsUpdate = true; });
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.98, 148).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: this.faceTexture, roughness: 0.35, metalness: 0.1 }),
    );
    this.rotor.add(disc);

    const gold = new THREE.MeshStandardMaterial({ color: '#f0c25a', roughness: 0.2, metalness: 0.95 });
    const fret = new THREE.BoxGeometry(0.24, 0.05, 0.012);
    for (let i = 0; i < N; i++) {
      const a = i * STEP + STEP / 2;
      const m = new THREE.Mesh(fret, gold);
      m.position.set(Math.cos(a) * 0.7, 0.025, Math.sin(a) * 0.7);
      m.rotation.y = -a;
      this.rotor.add(m);
    }
    const wood = new THREE.MeshStandardMaterial({ color: '#6b3415', roughness: 0.3, metalness: 0.05 });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.58, 0.13, 64), wood);
    cone.position.y = 0.065;
    this.rotor.add(cone);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.12, 32), gold);
    hub.position.y = 0.18;
    this.rotor.add(hub);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.36, 24), gold);
    spire.position.y = 0.42;
    this.rotor.add(spire);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), gold);
    cap.position.y = 0.62;
    this.rotor.add(cap);
    const ARM = 0.44;
    const arm = new THREE.CylinderGeometry(0.024, 0.024, ARM * 2, 12).rotateZ(Math.PI / 2);
    const knob = new THREE.SphereGeometry(0.055, 18, 14);
    for (let k = 0; k < 2; k++) {
      const a = new THREE.Mesh(arm, gold);
      a.position.y = 0.3;
      a.rotation.y = k * Math.PI / 2;
      this.rotor.add(a);
      for (const s of [-1, 1]) {
        const kb = new THREE.Mesh(knob, gold);
        kb.position.set(Math.cos(k * Math.PI / 2) * ARM * s, 0.3, -Math.sin(k * Math.PI / 2) * ARM * s);
        this.rotor.add(kb);
      }
    }
    this.glow = new THREE.Mesh(
      new THREE.RingGeometry(0.035, 0.06, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.95, depthWrite: false }),
    );
    this.glow.visible = false;
    this.rotor.add(this.glow);
  }

  placeCamera(distance) {
    this.camera.position.copy(VIEW_DIR).multiplyScalar(distance).add(VIEW_TARGET);
    this.camera.lookAt(VIEW_TARGET);
    this.camera.updateMatrixWorld();
  }

  onResize() {
    const corners = [];
    for (const x of [BOX.min.x, BOX.max.x]) for (const y of [BOX.min.y, BOX.max.y]) for (const z of [BOX.min.z, BOX.max.z]) corners.push(new THREE.Vector3(x, y, z));
    const p = new THREE.Vector3();
    let lo = 1.5, hi = 20;
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2;
      this.placeCamera(d);
      const fits = corners.every((c) => {
        p.copy(c).project(this.camera);
        return Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.95;
      });
      if (fits) hi = d;
      else lo = d;
    }
    this.placeCamera(hi);
  }

  pocketAngle(number) {
    return ROULETTE.wheel.indexOf(number) * STEP;
  }

  spin(number, reduced = false) {
    this.glow.visible = false;
    const target = this.pocketAngle(number);
    const startRel = this.ballMode === 'pocket' ? this.ballRel : this.trackAngle + this.rotorAngle;
    const turns = reduced ? 1 : 6;
    let end = target;
    while (end - startRel < turns * Math.PI * 2) end += Math.PI * 2;
    const duration = reduced ? 1.2 : SPIN_S;
    return new Promise((resolve) => {
      this.spinState = { t: 0, duration, from: startRel, to: end, target, resolve, lastFret: null };
      this.ballMode = 'spin';
    });
  }

  update(dt) {
    const s = this.spinState;
    const wanted = s ? SPIN_SPEED : IDLE_SPEED;
    this.speed += (wanted - this.speed) * Math.min(1, dt * (s ? 3 : 0.6));
    this.rotorAngle += this.speed * dt;
    this.rotor.rotation.y = this.rotorAngle;
    if (s) this.stepSpin(dt);
    this.placeBall();
  }

  stepSpin(dt) {
    const s = this.spinState;
    s.t += dt;
    const u = Math.min(1, s.t / s.duration);
    this.ballRel = lerp(s.from, s.to, easeOut(u));
    let r = TRACK_R, y = TRACK_Y;
    if (u > 0.6) {
      const k = Math.min(1, (u - 0.6) / 0.25);
      r = lerp(TRACK_R, 0.86, k);
      y = lerp(TRACK_Y, 0.06, k) + Math.abs(Math.sin(k * Math.PI * 3)) * 0.05 * (1 - k);
    }
    if (u > 0.85) {
      const k = Math.min(1, (u - 0.85) / 0.15);
      r = lerp(0.86, POCKET_R, easeOut(k));
      y = lerp(0.06, POCKET_Y, k) + Math.abs(Math.sin(k * Math.PI * 4)) * 0.035 * (1 - k);
    }
    this.ballR = r;
    this.ballY = y;
    if (u > 0.6) {
      const fret = Math.floor(this.ballRel / STEP);
      if (fret !== s.lastFret) {
        s.lastFret = fret;
        this.onTick?.(u);
      }
    }
    if (s.t >= s.duration + SETTLE_S) this.land();
  }

  land() {
    const s = this.spinState;
    this.ballRel = s.target;
    this.ballMode = 'pocket';
    this.spinState = null;
    this.glow.position.set(Math.cos(s.target) * 0.9, 0.006, Math.sin(s.target) * 0.9);
    this.glow.visible = true;
    this.placeBall();
    s.resolve();
  }

  settle() {
    if (this.spinState) this.land();
  }

  placeBall() {
    let r, y, angle;
    if (this.ballMode === 'track') {
      r = TRACK_R; y = TRACK_Y; angle = this.trackAngle;
    } else {
      r = this.ballMode === 'pocket' ? POCKET_R : this.ballR ?? TRACK_R;
      y = this.ballMode === 'pocket' ? POCKET_Y : this.ballY ?? TRACK_Y;
      angle = this.ballRel - this.rotorAngle;
    }
    this.ball.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
  }
}
