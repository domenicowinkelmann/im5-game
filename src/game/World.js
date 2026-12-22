import * as THREE from 'three';
import { Terrain, buildChunkGeometry, CHUNK_LEN, TERRAIN_MATERIAL, mulberry32 } from './terrain.js';
import * as E from './entities.js';
import { createViaduct } from './viaduct.js';
import { buildScenery } from './scenery.js';
import { DIFFICULTY, POWER_COIN } from '../shared/economy.js';

const AHEAD = 6;
const BEHIND = 1;

export class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.entities = [];
    this.coins = [];
    this.powerCoins = [];
    this.terrain = new Terrain(1);
    this.seed = 1;
  }

  reset(seed) {
    for (const i of [...this.chunks.keys()]) this.removeChunk(i);
    this.entities = [];
    this.coins = [];
    this.powerCoins = [];
    this.seed = seed;
    this.terrain = new Terrain(seed);
  }

  ensure(z) {
    const ci = Math.floor(-z / CHUNK_LEN);
    for (let i = ci - BEHIND; i <= ci + AHEAD; i++) if (!this.chunks.has(i)) this.addChunk(i);
    for (const i of [...this.chunks.keys()]) {
      if (i < ci - BEHIND - 1 || i > ci + AHEAD + 1) this.removeChunk(i);
    }
  }

  addChunk(i) {
    const mesh = new THREE.Mesh(buildChunkGeometry(this.terrain, i), TERRAIN_MATERIAL);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    const chunk = { index: i, mesh, entities: [], coins: [], powerCoins: [] };
    this.chunks.set(i, chunk);
    if (i >= 0) this.populate(chunk);
    chunk.scenery = buildScenery(this.terrain, i, this.seed, chunk.clear);
    this.scene.add(chunk.scenery.group);
  }

  removeChunk(i) {
    const c = this.chunks.get(i);
    if (!c) return;
    this.scene.remove(c.mesh);
    c.mesh.geometry.dispose();
    if (c.scenery) {
      this.scene.remove(c.scenery.group);
      c.scenery.dispose();
    }
    for (const e of c.entities) {
      this.scene.remove(e.object);
      e.dispose?.();
    }
    for (const k of c.coins) this.scene.remove(k.mesh);
    for (const k of c.powerCoins) this.scene.remove(k.mesh);
    this.entities = this.entities.filter((e) => e.chunk !== i);
    this.coins = this.coins.filter((k) => k.chunk !== i);
    this.powerCoins = this.powerCoins.filter((k) => k.chunk !== i);
    this.chunks.delete(i);
  }

  samples(z) {
    const T = this.terrain, r = mulberry32(0x5eed), x = T.centerX(z), group = new THREE.Group();
    const list = [
      E.createTrees([{ x: x - 12, z, y: T.height(x - 12, z), r: 2.6, h: 9 }], z),
      E.createSpires([{ x: x + 12, z, y: T.height(x + 12, z), r: 3.2, h: 30 }], z),
      E.createCableCar(T, z, 20, r),
      E.createBirdFlock(T, x, z, 12, 3, r),
      E.createHelicopter(x, T.height(x, z) + 25, z, r),
      E.createPlane(T, 0, z, 25, r),
      ...[0, 1, 2, 3, 4, 5].map(() => createViaduct(T, z - 20, r, { d: 0.5 }).entity),
    ];
    for (const e of list) {
      e.object.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
      });
      group.add(e.object);
    }
    for (const type of ['bronze', 'silver', 'gold', 'diamond']) group.add(E.createCoin(type, x, T.height(x, z) + 8, z).mesh);
    group.add(E.createPowerCoin(x + 4, T.height(x, z) + 8, z).mesh);
    return { group, dispose: () => list.forEach((e) => e.dispose?.()) };
  }

  addEntity(chunk, e) {
    e.chunk = chunk.index;
    chunk.entities.push(e);
    this.entities.push(e);
    e.object.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
    });
    this.scene.add(e.object);
  }

  addCoin(chunk, type, x, y, z) {
    const c = E.createCoin(type, x, y, z);
    c.chunk = chunk.index;
    chunk.coins.push(c);
    this.coins.push(c);
    this.scene.add(c.mesh);
  }

  addCoinAt(type, x, y, z) {
    const chunk = this.chunks.get(Math.floor(-z / CHUNK_LEN));
    if (chunk) this.addCoin(chunk, type, x, y, z);
    return !!chunk;
  }

  addPowerCoin(chunk, x, y, z) {
    const c = E.createPowerCoin(x, y, z);
    c.chunk = chunk.index;
    chunk.powerCoins.push(c);
    this.powerCoins.push(c);
    this.scene.add(c.mesh);
  }

  coinLine(chunk, type, z, n, spacing, alt, xOff, clear) {
    const T = this.terrain;
    for (let k = 0; k < n; k++) {
      const zz = z - k * spacing;
      const xx = T.centerX(zz) + xOff + Math.sin(k * 0.6) * 3;
      this.addCoin(chunk, type, xx, T.height(xx, zz) + alt, zz);
      clear.push({ x: xx, z: zz, rad: 9 });
    }
  }

  populate(chunk) {
    const T = this.terrain;
    const i = chunk.index;
    const r = mulberry32(this.seed * 31 + i * 7919);
    const lvl = Math.min(DIFFICULTY.max, i / DIFFICULTY.rampChunks);
    const d = Math.min(1, lvl);
    const hard = Math.max(0, lvl - 1);
    const zTop = -i * CHUNK_LEN;
    const third = CHUNK_LEN / 3;
    const slots = [0, 1, 2].sort(() => r() - 0.5);
    const slotZ = (s) => zTop - s * third - third * (0.15 + r() * 0.5);
    const clear = [];

    this.coinLine(chunk, 'bronze', slotZ(slots[0]), 8 - Math.round(3 * d), 7, 22 + r() * 14, (r() * 2 - 1) * 25, clear);

    let viaductZ = null;
    if (i >= 1 && r() < 0.55 + 0.25 * d) {
      const z = slotZ(slots[1]);
      const { entity, spots, clear: around } = createViaduct(T, z, r, { d, hard });
      this.addEntity(chunk, entity);
      for (const s of spots) {
        if (s.type === 'gold' && r() < 0.55 * d) s.type = 'silver';
        this.addCoin(chunk, s.type, s.x, s.y, s.z);
      }
      clear.push(...around);
      viaductZ = z;
    } else if (r() < 0.5 - 0.25 * d) {
      this.coinLine(chunk, 'bronze', slotZ(slots[1]), 6, 7, 14 + r() * 10, (r() * 2 - 1) * 30, clear);
    }

    if (r() < 0.85 - 0.5 * d) {
      const n = 6 - Math.round(2 * d);
      const z = slotZ(slots[2]);
      const xOff = (r() * 2 - 1) * 18;
      this.coinLine(chunk, 'silver', z, n, 6, 3.4 + r() * 1.4, xOff, clear);
      if (r() < 0.08 + 0.04 * hard) {
        const zz = z - n * 6;
        const xx = T.centerX(zz) + xOff;
        this.addCoin(chunk, 'diamond', xx, T.height(xx, zz) + 3.6, zz);
      }
    }

    const trees = [];
    const nTrees = 14 + Math.floor(r() * 12);
    for (let k = 0; k < nTrees * 3 && trees.length < nTrees; k++) {
      const z = zTop - r() * CHUNK_LEN;
      const x = T.centerX(z) + (r() * 2 - 1) * 75;
      if (T.shape(x, z) > 30) continue;
      if (clear.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < c.rad * c.rad)) continue;
      const s = 0.8 + r() * 0.9;
      trees.push({ x, z, y: T.height(x, z), r: 2.6 * s, h: 9 * s });
    }
    if (trees.length) this.addEntity(chunk, E.createTrees(trees, zTop - CHUNK_LEN / 2));

    if (i >= POWER_COIN.minChunk && r() < POWER_COIN.chance) {
      const z0 = zTop - (0.2 + r() * 0.6) * CHUNK_LEN;
      const side = (r() * 2 - 1) * POWER_COIN.spread;
      const alt = POWER_COIN.minAlt + r() * (POWER_COIN.maxAlt - POWER_COIN.minAlt);
      const spot = [0, 14, -14, 28, -28, 42, -42]
        .map((dz) => z0 + dz)
        .filter((z) => z < zTop - 8 && z > zTop - CHUNK_LEN + 8)
        .map((z) => ({ x: T.centerX(z) + side, z }))
        .find(({ x, z }) => {
          const y = T.height(x, z) + alt;
          if (clear.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.rad + 4) ** 2)) return false;
          if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (t.r + 3) ** 2 && t.y + t.h + 3 > y)) return false;
          return [-6, 6].every((dx) => T.height(x + dx, z) < y - 4) && T.height(x, z + 12) < y + 6;
        });
      if (spot) {
        this.addPowerCoin(chunk, spot.x, T.height(spot.x, spot.z) + alt, spot.z);
        clear.push({ x: spot.x, z: spot.z, rad: 10 });
      }
    }

    if (lvl > 0.55) {
      const spires = [];
      const want = Math.floor((lvl - 0.45) * 3 + r() * 2);
      for (let k = 0; k < want * 4 && spires.length < want; k++) {
        const z = zTop - r() * CHUNK_LEN;
        const x = T.centerX(z) + (r() * 2 - 1) * 32;
        if (clear.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < c.rad * c.rad)) continue;
        const s = 0.9 + r() * 0.7;
        spires.push({ x, z, y: T.height(x, z), r: 3.2 * s, h: 26 + r() * 22 });
        clear.push({ x, z, rad: 8 });
      }
      if (spires.length) this.addEntity(chunk, E.createSpires(spires, zTop - CHUNK_LEN / 2));
    }

    if (lvl > 0.8 && r() < 0.2 + 0.25 * hard) {
      const z = zTop - CHUNK_LEN * (0.25 + r() * 0.5);
      if (viaductZ === null || Math.abs(z - viaductZ) > 30) this.addEntity(chunk, E.createCableCar(T, z, 14 + r() * 20, r));
    }

    if (i >= 1 && r() < 0.3 + 0.35 * d + 0.25 * hard) {
      const z = zTop - r() * CHUNK_LEN;
      const x = T.centerX(z) + (r() * 2 - 1) * 20;
      this.addEntity(chunk, E.createBirdFlock(T, x, z, 8 + r() * 22, 5 + Math.floor(r() * (5 + 4 * hard)), r));
    }
    if (i >= 2 && r() < 0.12 + 0.3 * d + 0.3 * hard) {
      const z = zTop - r() * CHUNK_LEN;
      const x = T.centerX(z) + (r() * 2 - 1) * 25;
      this.addEntity(chunk, E.createHelicopter(x, T.height(x, z) + 18 + r() * 22, z, r));
    }
    if (i >= 3 && r() < 0.08 + 0.25 * d + 0.2 * hard) {
      this.addEntity(chunk, E.createPlane(T, (r() * 2 - 1) * 15, zTop - CHUNK_LEN * 0.5, 22 + r() * 25, r));
    }
    chunk.clear = [...clear, ...trees.map((t) => ({ x: t.x, z: t.z, rad: t.r + 2 }))];
  }

  update(dt, t, focus) {
    this.ensure(focus.z);
    for (const e of this.entities) if (e.update) e.update(dt, t, focus);
    for (const c of this.coins) if (!c.collected) c.mesh.rotation.y += dt * 2.5;
    for (const c of this.powerCoins) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 3.5;
      c.ring.rotation.x = t * 2.2;
      c.mesh.position.y += Math.sin(t * 3 + c.mesh.position.z) * dt * 0.8;
    }
  }

  hitEntity(p, r) {
    for (const e of this.entities) {
      if (!e.hit || Math.abs(e.getZ() - p.z) > e.span + 20) continue;
      const cause = e.hit(p, r);
      if (cause) return { entity: e, cause };
    }
    return null;
  }

  checkHit(p, r) {
    return this.hitEntity(p, r)?.cause ?? null;
  }

  smash(entity, p, r) {
    if (entity.smash?.(p, r)) return;
    this.scene.remove(entity.object);
    entity.dispose?.();
    this.entities = this.entities.filter((e) => e !== entity);
    const chunk = this.chunks.get(entity.chunk);
    if (chunk) chunk.entities = chunk.entities.filter((e) => e !== entity);
  }

  collect(p, onCollect, magnet = 0, dt = 0) {
    const reach = Math.max(8, magnet);
    for (const c of this.coins) {
      if (c.collected || Math.abs(c.mesh.position.z - p.z) > reach) continue;
      const d2 = c.mesh.position.distanceToSquared(p);
      if (magnet && d2 < magnet * magnet) c.mesh.position.lerp(p, Math.min(1, dt * 9));
      const reachR = magnet ? c.radius * 1.8 : c.radius;
      if (c.mesh.position.distanceToSquared(p) < reachR * reachR) {
        c.collected = true;
        this.scene.remove(c.mesh);
        onCollect(c);
      }
    }
  }

  collectPower(p, onCollect) {
    for (const c of this.powerCoins) {
      if (c.collected || Math.abs(c.mesh.position.z - p.z) > 8) continue;
      if (c.mesh.position.distanceToSquared(p) < c.radius * c.radius) {
        c.collected = true;
        this.scene.remove(c.mesh);
        onCollect(c);
      }
    }
  }

  archState(p) {
    let inside = false, passed = 0;
    for (const e of this.entities) {
      if (e.kind !== 'arch' || Math.abs(e.getZ() - p.z) > 60) continue;
      if (e.inside(p)) { e.wasInside = true; inside = true; }
      else if (e.wasInside && !e.passed && p.z < e.opening.zBack) { e.passed = true; passed++; }
    }
    return { inside, passed };
  }
}
