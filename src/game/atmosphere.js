import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(0.6, 0.55, -0.58).normalize();
export const SUN_COLOR = new THREE.Color('#ffdcb0');

const RAY_SPACING = 58;
const MIST_SPACING = 42;
const hash = (k, s) => {
  const x = Math.sin(k * 127.1 + s * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const smooth = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function radial(stops) {
  return canvasTexture(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    for (const [at, c] of stops) g.addColorStop(at, c);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

function rayTexture() {
  return canvasTexture(64, 256, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const lines = [[0.5, 0.22, 1], [0.32, 0.13, 0.45], [0.7, 0.14, 0.4]];
    for (let y = 0; y < h; y++) {
      const v = 1 - y / (h - 1);
      const along = Math.pow(v, 1.6) * smooth(0, 0.12, v) * smooth(1, 0.9, v);
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1);
        let a = 0;
        for (const [c, s, k] of lines) a += k * Math.exp(-((u - c) ** 2) / (2 * s * s));
        const i = (y * w + x) * 4;
        img.data[i] = 255;
        img.data[i + 1] = 255;
        img.data[i + 2] = 255;
        img.data[i + 3] = Math.min(255, a * along * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  });
}

function mistTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    const rnd = (k) => hash(k, 3.7);
    for (let k = 0; k < 18; k++) {
      const x = w * (0.18 + rnd(k) * 0.64), y = h * (0.38 + rnd(k + 40) * 0.3);
      const r = h * (0.22 + rnd(k + 80) * 0.26);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.22)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  });
}

export class Atmosphere {
  constructor(scene, quality) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const high = quality === 'high';
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radial([[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,246,225,0.95)'], [0.3, 'rgba(255,214,150,0.35)'], [1, 'rgba(255,190,120,0)']]),
      color: new THREE.Color(2.6, 2.2, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true,
    }));
    this.sun.scale.setScalar(300);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radial([[0, 'rgba(255,220,170,0.55)'], [0.4, 'rgba(255,200,140,0.16)'], [1, 'rgba(255,190,120,0)']]),
      color: new THREE.Color(1, 0.85, 0.65), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true,
    }));
    this.halo.scale.setScalar(1100);
    this.group.add(this.halo, this.sun);

    const rayTex = rayTexture();
    const rayGeo = new THREE.PlaneGeometry(1, 1);
    this.rays = Array.from({ length: high ? 9 : 5 }, () => {
      const m = new THREE.Mesh(rayGeo, new THREE.MeshBasicMaterial({
        map: rayTex, color: SUN_COLOR, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true,
      }));
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      m.renderOrder = 2;
      this.group.add(m);
      return m;
    });

    const mistTex = mistTexture();
    this.mist = Array.from({ length: high ? 14 : 6 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: mistTex, color: '#f1f4f6', transparent: true, opacity: 0, depthWrite: false, fog: true,
      }));
      s.renderOrder = 1;
      this.group.add(s);
      return s;
    });

    this._x = new THREE.Vector3();
    this._y = new THREE.Vector3();
    this._z = new THREE.Vector3();
    this._c = new THREE.Vector3();
    this._to = new THREE.Vector3();
  }

  update(camera, terrain, t) {
    const cam = camera.position;
    this.sun.position.copy(SUN_DIR).multiplyScalar(1250).add(cam);
    this.halo.position.copy(SUN_DIR).multiplyScalar(1300).add(cam);

    const baseRay = Math.floor(-cam.z / RAY_SPACING) - 1;
    this.rays.forEach((m, i) => {
      const k = baseRay + i;
      const z = -k * RAY_SPACING - hash(k, 1) * RAY_SPACING * 0.6;
      const x = terrain.centerX(z) + (hash(k, 2) * 2 - 1) * 34;
      const len = 190 + hash(k, 3) * 110, width = 22 + hash(k, 4) * 30;
      this._c.set(x, terrain.base(z) + 38 + hash(k, 5) * 30, z);
      this._y.copy(SUN_DIR);
      this._to.copy(cam).sub(this._c);
      this._x.crossVectors(this._y, this._to).normalize();
      this._z.crossVectors(this._x, this._y).normalize();
      this._c.addScaledVector(SUN_DIR, len * 0.18);
      m.matrix.makeBasis(this._x.multiplyScalar(width), this._y.multiplyScalar(len), this._z).setPosition(this._c);
      const d = this._to.length();
      const fade = smooth(30, 90, d) * smooth(620, 300, d);
      m.material.opacity = (0.035 + hash(k, 6) * 0.05) * fade * (0.75 + 0.25 * Math.sin(t * 0.35 + k * 1.7));
      m.visible = m.material.opacity > 0.002;
    });

    const baseMist = Math.floor(-cam.z / MIST_SPACING) - 1;
    this.mist.forEach((s, i) => {
      const k = baseMist + i;
      const z = -k * MIST_SPACING - hash(k, 7) * MIST_SPACING;
      const side = hash(k, 8) < 0.5 ? -1 : 1;
      const x = terrain.centerX(z) + side * (42 + hash(k, 9) * 50);
      s.position.set(x, terrain.height(x, z) + 6 + hash(k, 10) * 14 + Math.sin(t * 0.2 + k) * 1.5, z);
      const w = 70 + hash(k, 11) * 60;
      s.scale.set(w, w * 0.45, 1);
      const d = s.position.distanceTo(cam);
      s.material.opacity = (0.13 + hash(k, 12) * 0.13) * smooth(35, 110, d);
      s.visible = s.material.opacity > 0.01;
    });
  }
}
