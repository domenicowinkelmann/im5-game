import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const SPAN = 2.1;

const MODELS = {
  globi: { url: new URL('../assets/characters/globi.glb', import.meta.url).href, flip: false },
  toni: { url: new URL('../assets/characters/toni.glb', import.meta.url).href, flip: false },
  goelae: { url: new URL('../assets/characters/goelae.glb', import.meta.url).href, flip: false },
  pingu: { url: new URL('../assets/characters/pingu.glb', import.meta.url).href, flip: false },
};

const BONES = {
  upper: ['upperarml', 'upperarmr', 'leftarm', 'rightarm'],
  fore: ['forearml', 'forearmr', 'leftforearm', 'rightforearm'],
  hand: ['handl', 'handr', 'lefthand', 'righthand'],
  thigh: ['thighl', 'thighr', 'leftupleg', 'rightupleg'],
  shin: ['shinl', 'shinr', 'leftleg', 'rightleg'],
  foot: ['footl', 'footr', 'leftfoot', 'rightfoot'],
};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const pending = new Map();
const key = (o) => o.name.replace(/[^a-z]/gi, '').toLowerCase();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();

function find(root, names) {
  let hit = null;
  root.traverse((o) => { if (!hit && o.isBone && names.includes(key(o))) hit = o; });
  return hit;
}

function aim(bone, child, dir) {
  bone.updateWorldMatrix(true, true);
  const a = bone.getWorldPosition(v1);
  const cur = child.getWorldPosition(v2).sub(a).normalize();
  q1.setFromUnitVectors(cur, dir);
  bone.getWorldQuaternion(q2);
  q1.multiply(q2);
  bone.parent.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q1));
  bone.updateWorldMatrix(false, true);
}

function pose(root) {
  root.updateWorldMatrix(true, true);
  const chains = [];
  root.traverse((o) => {
    if (!o.isBone) return;
    const k = key(o);
    if (BONES.upper.includes(k)) chains.push([o, BONES.fore, BONES.hand, 'arm']);
    if (BONES.thigh.includes(k)) chains.push([o, BONES.shin, BONES.foot, 'leg']);
  });
  for (const [top, midNames, endNames, kind] of chains) {
    const mid = find(top, midNames);
    const end = mid && find(mid, endNames);
    if (!mid || !end) continue;
    const side = Math.sign(top.getWorldPosition(v1).x) || 1;
    const dir = kind === 'arm' ? new THREE.Vector3(side * 0.96, 0.28, 0).normalize() : new THREE.Vector3(side * 0.26, -0.97, 0).normalize();
    aim(top, mid, dir);
    aim(mid, end, dir);
  }
}

function landmarks(root) {
  root.updateWorldMatrix(true, true);
  const pick = (names) => {
    const out = [];
    root.traverse((o) => { if (o.isBone && names.includes(key(o))) out.push(o.getWorldPosition(new THREE.Vector3())); });
    return out;
  };
  return {
    hands: pick(BONES.hand), shoulders: pick(BONES.upper), hips: pick(BONES.thigh), feet: pick(BONES.foot), head: pick(['head']),
  };
}

const avg = (arr, f, d) => (arr.length ? arr.reduce((s, p) => s + f(p), 0) / arr.length : d);
const UP = new THREE.Vector3(0, 1, 0);

function armBones(holder) {
  holder.updateWorldMatrix(true, true);
  const arms = [];
  holder.traverse((o) => {
    if (!o.isBone || !BONES.upper.includes(key(o)) || !o.parent) return;
    const axis = UP.clone().applyQuaternion(o.parent.getWorldQuaternion(q1).invert());
    arms.push({ name: o.name, bone: o, base: o.quaternion.clone(), axis, side: Math.sign(o.getWorldPosition(v1).x) || 1 });
  });
  return arms;
}

function fitToFlight(scene, flip) {
  const holder = new THREE.Group();
  const orient = new THREE.Group();
  orient.add(scene);
  if (flip) scene.rotation.y = Math.PI;
  pose(scene);
  orient.rotation.set(-Math.PI / 2, 0, Math.PI, 'ZXY');
  holder.add(orient);
  const lm = landmarks(holder);
  const span = lm.hands.length >= 2 ? Math.abs(lm.hands[0].x - lm.hands[1].x) : 1;
  orient.scale.setScalar(SPAN / (span || 1));
  const lm2 = landmarks(holder);
  const core = [...lm2.shoulders, ...lm2.hips];
  orient.position.set(
    -avg(lm2.hands, (p) => p.x, 0),
    -avg(core, (p) => p.y, 0) + 0.05,
    -0.4 - avg(lm2.shoulders, (p) => p.z, -0.4),
  );
  const lm3 = landmarks(holder);
  const arms = armBones(holder);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => { if (m?.map) m.map.anisotropy = 4; });
  });
  return {
    group: holder,
    arms,
    landmarks: {
      shoulderX: avg(lm3.shoulders, (p) => Math.abs(p.x), 0.17),
      handX: avg(lm3.hands, (p) => Math.abs(p.x), SPAN / 2),
      handZ: avg(lm3.hands, (p) => p.z, -0.35),
      shoulderZ: avg(lm3.shoulders, (p) => p.z, -0.4),
      hipZ: avg(lm3.hips, (p) => p.z, 0.2),
      footX: Math.max(0.22, avg(lm3.feet, (p) => Math.abs(p.x), 0.3)),
      footZ: avg(lm3.feet, (p) => p.z, 0.85) + 0.08,
      noseZ: avg(lm3.head, (p) => p.z, -0.6) - 0.2,
    },
  };
}

export function loadCharacter(model) {
  const cfg = MODELS[model];
  if (!cfg) return Promise.reject(new Error('unknown model'));
  if (!pending.has(model)) {
    pending.set(model, loader.loadAsync(cfg.url).then((gltf) => fitToFlight(gltf.scene, cfg.flip)));
  }
  return pending.get(model);
}

export function foldArms(body, angle) {
  for (const arm of body.arms ?? []) {
    if (arm.pivot) arm.pivot.rotation.y = -arm.side * angle;
    else arm.bone.quaternion.setFromAxisAngle(arm.axis, -arm.side * angle).multiply(arm.base);
  }
}

export function restArms(fitted, copy) {
  for (const arm of fitted.arms ?? []) copy.getObjectByName(arm.name)?.quaternion.copy(arm.base);
}

export function buildDude(mats) {
  const g = new THREE.Group();
  const arms = [];
  const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const mesh = (geo, mat, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    parent.add(m);
    return m;
  };
  const ball = (r, mat, p, parent = g, scale = null) => {
    const m = mesh(new THREE.SphereGeometry(r, 18, 14), mat, parent);
    m.position.set(...p);
    if (scale) m.scale.set(...scale);
    return m;
  };
  const seg = (from, to, r1, r2, mat, parent = g) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const m = mesh(new THREE.CylinderGeometry(r2, r1, a.distanceTo(b), 16, 6), mat, parent);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(Y, b.sub(a).normalize());
    return m;
  };
  const ring = (r, tube, mat, center, axis) => {
    const m = mesh(new THREE.TorusGeometry(r, tube, 8, 36), mat);
    m.position.copy(center);
    m.quaternion.setFromUnitVectors(Z, axis);
    return m;
  };

  const profile = [[0, -0.01], [0.07, 0], [0.13, 0.03], [0.2, 0.09], [0.21, 0.2], [0.19, 0.32], [0.16, 0.43], [0.165, 0.53], [0.17, 0.6], [0.13, 0.68], [0, 0.72]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  mesh(new THREE.LatheGeometry(profile, 24).rotateX(Math.PI / 2).scale(1.18, 0.82, 1), mats.body).position.z = -0.52;

  const head = new THREE.Vector3(0, -0.035, -0.69);
  const face = new THREE.Vector3(0, -0.95, -0.3).normalize();
  const crown = new THREE.Vector3(0, 0.3, -0.95).normalize();
  const back = face.clone().negate().add(crown).normalize();
  seg([0, 0, -0.5], [0, -0.025, -0.6], 0.07, 0.064, mats.skin);
  ball(0.15, mats.skin, head.toArray());
  const helmet = mesh(new THREE.SphereGeometry(0.168, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), mats.helmet);
  helmet.position.copy(head);
  helmet.quaternion.setFromUnitVectors(Y, back);
  ring(0.156, 0.016, mats.accent, head.clone().addScaledVector(back, -0.062), back);
  const front = new THREE.Group();
  front.position.copy(head);
  front.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), crown, face));
  g.add(front);
  const strap = mesh(new THREE.TorusGeometry(0.157, 0.012, 8, 36), mats.accent, front);
  strap.position.y = 0.025;
  strap.rotation.x = Math.PI / 2;
  const goggles = new THREE.Group();
  goggles.position.set(0, 0.025, 0.13);
  front.add(goggles);
  mesh(new RoundedBoxGeometry(0.27, 0.1, 0.06, 2, 0.03), mats.accent, goggles);
  for (const x of [-0.06, 0.06]) {
    const lens = mesh(new THREE.SphereGeometry(0.042, 16, 12), mats.visor, goggles);
    lens.position.set(x, 0, 0.022);
    lens.scale.set(1.15, 0.85, 0.45);
  }
  ball(0.024, mats.skin, [0, -0.035, 0.148], front);
  const smile = mesh(new THREE.TorusGeometry(0.038, 0.008, 6, 16, Math.PI), mats.accent, front);
  smile.position.set(0, -0.06, 0.135);
  smile.rotation.z = Math.PI;

  const pack = mesh(new RoundedBoxGeometry(0.34, 0.14, 0.42, 4, 0.06), mats.accent);
  pack.position.set(0, 0.22, -0.25);
  pack.userData.overSuit = true;
  ball(0.03, mats.helmet, [0.12, 0.27, -0.03]).userData.overSuit = true;
  for (const s of [-1, 1]) {
    seg([s * 0.12, -0.19, -0.47], [s * 0.1, -0.18, 0.06], 0.018, 0.018, mats.accent).userData.overSuit = true;
  }
  for (const [w, mat, y] of [[0.28, mats.accent, -0.2], [0.055, mats.helmet, -0.208]]) {
    const part = mesh(new THREE.BoxGeometry(w, 0.022, w > 0.1 ? 0.035 : 0.045), mat);
    part.position.set(0, y, -0.3);
    part.userData.overSuit = true;
  }

  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.25, 0.01, -0.41);
    g.add(arm);
    arms.push({ pivot: arm, side: s });
    ball(0.08, mats.body, [0, 0, 0], arm);
    seg([0, 0, 0], [s * 0.4, 0, 0], 0.07, 0.058, mats.body, arm);
    ball(0.058, mats.body, [s * 0.4, 0, 0], arm);
    seg([s * 0.4, 0, 0], [s * 0.72, 0, 0], 0.056, 0.047, mats.body, arm);
    seg([s * 0.69, 0, 0], [s * 0.75, 0, 0], 0.056, 0.056, mats.accent, arm);
    ball(0.062, mats.accent, [s * 0.81, -0.005, 0], arm, [1.25, 0.72, 1]);
    ball(0.026, mats.accent, [s * 0.775, -0.03, -0.05], arm);

    const hip = [s * 0.11, 0, 0.16], knee = [s * 0.19, 0, 0.54], ankle = [s * 0.27, 0, 0.86];
    ball(0.09, mats.body, hip);
    seg(hip, knee, 0.088, 0.07, mats.body);
    ball(0.07, mats.body, knee);
    seg(knee, ankle, 0.068, 0.055, mats.body);
    const thigh = new THREE.Vector3(...knee).sub(new THREE.Vector3(...hip)).normalize();
    ring(0.112, 0.016, mats.accent, new THREE.Vector3(...hip).addScaledVector(thigh, 0.1), thigh).userData.overSuit = true;
    seg([s * 0.255, 0, 0.8], ankle, 0.06, 0.062, mats.accent);
    const toe = new THREE.Vector3(0, -0.55, 0.85).normalize();
    const boot = mesh(new THREE.CapsuleGeometry(0.06, 0.12, 6, 14), mats.accent);
    boot.position.set(...ankle).addScaledVector(toe, 0.08);
    boot.quaternion.setFromUnitVectors(Y, toe);
  }
  return {
    group: g,
    arms,
    landmarks: { shoulderX: 0.25, handX: 1.05, handZ: -0.39, shoulderZ: -0.41, hipZ: 0.17, footX: 0.28, footZ: 0.97, noseZ: -0.86 },
  };
}
