import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { buildDude, loadCharacter, restArms } from './characters.js';

const SIZE = 192;
const done = new Map();
const pending = new Map();
const silhouette = new THREE.MeshBasicMaterial({ color: '#a7b2c1' });
let renderer = null;
let idle = 0;
let dudeMats = null;

function stage() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setClearColor(0x000000, 0);
  }
  clearTimeout(idle);
  idle = setTimeout(() => {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer = null;
  }, 3000);
  return renderer;
}

function makeDude() {
  dudeMats ??= {
    body: new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.55 }),
    accent: new THREE.MeshStandardMaterial({ color: '#1d2633', roughness: 0.6 }),
    skin: new THREE.MeshStandardMaterial({ color: '#f1c7a5', roughness: 0.8 }),
    helmet: new THREE.MeshStandardMaterial({ color: '#f6f6f6', roughness: 0.22, metalness: 0.1 }),
    visor: new THREE.MeshStandardMaterial({ color: '#1a2433', roughness: 0.06, metalness: 0.7, emissive: '#1d3a66', emissiveIntensity: 0.4 }),
  };
  return buildDude(dudeMats).group;
}

async function makeBody(item) {
  if (!item.model) return { body: makeDude(), own: true };
  const fitted = await loadCharacter(item.model);
  const body = clone(fitted.group);
  restArms(fitted, body);
  const shells = [];
  body.traverse((o) => { if (o.userData.suitShell) shells.push(o); });
  for (const o of shells) o.removeFromParent();
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  body.scale.setScalar(1);
  return { body, own: false };
}

function shoot(body, owned) {
  const scene = new THREE.Scene();
  const pivot = new THREE.Group();
  pivot.rotation.set(Math.PI / 2, Math.PI, 0, 'YXZ');
  pivot.add(body);
  scene.add(pivot);
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(pivot, true);
  const size = box.getSize(new THREE.Vector3());
  pivot.position.sub(box.getCenter(new THREE.Vector3()));
  const r = (Math.max(size.x, size.y) / 2) * 1.06;
  const cam = new THREE.OrthographicCamera(-r, r, r, -r, -50, 50);
  if (owned) {
    scene.add(new THREE.HemisphereLight('#ffffff', '#7d8ea6', 1.7));
    const sun = new THREE.DirectionalLight('#fff4e2', 2.4);
    sun.position.set(2, 4, 6);
    scene.add(sun);
  } else {
    scene.overrideMaterial = silhouette;
  }
  const gl = stage();
  gl.render(scene, cam);
  return gl.domElement.toDataURL('image/png');
}

export const cachedPortrait = (item, owned) => done.get(`${item.id}:${owned ? 1 : 0}`) ?? null;

export function portrait(item, owned) {
  const key = `${item.id}:${owned ? 1 : 0}`;
  if (!pending.has(key)) {
    pending.set(key, makeBody(item).then(({ body, own }) => {
      const url = shoot(body, owned);
      if (own) body.traverse((o) => o.geometry?.dispose());
      done.set(key, url);
      return url;
    }).catch((e) => {
      pending.delete(key);
      throw e;
    }));
  }
  return pending.get(key);
}
