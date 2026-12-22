import * as THREE from 'three';
import { World } from './World.js';
import { Player, jetTrack, jetLanes, trackX, trackY } from './Player.js';
import { Input } from './Input.js';
import { audio } from './audio.js';
import { api } from '../api/index.js';
import { collectContext } from '../api/context.js';
import { showRewardedAd, showInterstitial } from '../ads/adHooks.js';
import { Atmosphere, SUN_DIR, SUN_COLOR } from './atmosphere.js';
import { detectQuality, createPost, pixelRatioFor } from './postfx.js';
import { createBackdrop, FRONT_LAYER } from './backdrop.js';
import {
  COIN_TYPES, MULTIPLIER, TUNNEL_BONUS, STYLE_PER_SECOND, ACCOUNT, ADS, POWERUPS, POWERUP_ORDER, POWERUP_RULES, noPowerups,
  DIFFICULTY, CHUNK_LENGTH,
} from '../shared/economy.js';

const HORIZON = new THREE.Color('#b9cfe2');
const SHADOW_EXTENT = { high: 120, low: 90 };
const SHADOW_SIZE = { high: 2048, low: 1024 };
const clamp = THREE.MathUtils.clamp;
const SHOW_SPIN = 0.55;
const ENGAGE_TIMEOUT_MS = 2500;

function makeSky() {
  const geo = new THREE.SphereGeometry(1400, 64, 32);
  const top = new THREE.Color('#1d5fbf'), mid = new THREE.Color('#5d9ade'), haze = new THREE.Color('#dfe7ee');
  const bottom = new THREE.Color('#d7e2ea'), glow = new THREE.Color('#ffd9a8'), core = new THREE.Color('#fff1d6');
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), dir = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i).normalize();
    const y = dir.y;
    if (y > 0) {
      c.copy(HORIZON).lerp(mid, Math.min(1, Math.pow(y / 0.32, 0.8)));
      if (y > 0.32) c.lerp(top, Math.pow((y - 0.32) / 0.68, 0.7));
      c.lerp(haze, Math.max(0, 1 - y / 0.08) * 0.5);
    } else c.copy(HORIZON).lerp(bottom, Math.min(1, -y * 3));
    const sun = Math.max(0, dir.dot(SUN_DIR));
    c.lerp(glow, Math.pow(sun, 6) * 0.55 + Math.max(0, 0.18 - Math.abs(y)) * Math.pow(sun, 2) * 1.6);
    c.lerp(core, Math.pow(sun, 60) * 0.7);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  mesh.renderOrder = -1;
  return mesh;
}

export class Game {
  constructor(canvas, ui) {
    this.ui = ui;
    this.quality = detectQuality();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality !== 'high', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = HORIZON;
    this.scene.fog = new THREE.Fog(HORIZON, 240, 900);
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.5, 1800);

    this.scene.add(new THREE.HemisphereLight('#b4d0f2', '#5d6440', 0.95));
    this.sun = new THREE.DirectionalLight(SUN_COLOR, 2.8);
    this.sun.castShadow = true;
    const ext = SHADOW_EXTENT[this.quality];
    const sc = this.sun.shadow;
    sc.mapSize.set(SHADOW_SIZE[this.quality], SHADOW_SIZE[this.quality]);
    Object.assign(sc.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 1100 });
    sc.camera.updateProjectionMatrix();
    sc.bias = -0.0006;
    sc.normalBias = 0.35;
    sc.radius = this.quality === 'high' ? 2.2 : 1.4;
    sc.intensity = 0.82;
    this.shadowTexel = (ext * 2) / SHADOW_SIZE[this.quality];
    this.sunRot = new THREE.Matrix4().lookAt(SUN_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    this.sunRotInv = this.sunRot.clone().transpose();
    this._sc = new THREE.Vector3();
    this.scene.add(this.sun, this.sun.target);
    this.sky = makeSky();
    this.scene.add(this.sky);
    this.atmosphere = new Atmosphere(this.scene, this.quality);
    this.post = createPost(this.renderer, this.scene, this.camera, this.quality);
    this.backdrop = createBackdrop(this.renderer);

    this.world = new World(this.scene);
    this.player = new Player(this.scene);
    this.input = new Input(canvas);

    this.state = 'menu';
    this.leaving = false;
    this.menuEngaged = false;
    this.lastNewHighscore = false;
    this.adAwaitingPlay = null;
    this.consentPending = null;
    this.sessionUser = null;
    this.clock = new THREE.Clock();
    this.t = 0;
    this.menuPos = new THREE.Vector3();
    this.showSpin = 0;
    this.showVel = SHOW_SPIN;
    this.showDrag = null;
    this.showOn = false;
    this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.bindShowcaseDrag();
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.shake = 0;
    this.debris = [];
    this._v = new THREE.Vector3();
    this._f = new THREE.Vector3();

    window.addEventListener('resize', () => this.resize());
    this.resize();

    window.addEventListener('keydown', (e) => {
      const kind = POWERUP_ORDER.find((k) => POWERUPS[k].key === e.code || POWERUPS[k].key.replace('Digit', 'Numpad') === e.code);
      if (kind && this.state === 'playing' && !e.repeat) {
        e.preventDefault();
        this.activatePowerup(kind);
        return;
      }
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      if (this.state !== 'dead' || this.ui.current !== 'gameover' || this.ui.blocked || this.leaving) return;
      if (e.target instanceof HTMLButtonElement && e.target.id !== 'btn-retry') return;
      e.preventDefault();
      this.leaveGameOver('retry');
    });
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const ratio = pixelRatioFor(this.quality, w, h);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h, ratio);
    this.backdrop.setSize();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  updateLight() {
    const focus = this.state === 'menu' ? this.menuPos : this.player.pos;
    const f = this._sc.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    f.y = 0;
    f.normalize().multiplyScalar(SHADOW_EXTENT[this.quality] * 0.45).add(focus);
    f.applyMatrix4(this.sunRotInv);
    f.x = Math.round(f.x / this.shadowTexel) * this.shadowTexel;
    f.y = Math.round(f.y / this.shadowTexel) * this.shadowTexel;
    f.applyMatrix4(this.sunRot);
    this.sun.target.position.copy(f);
    this.sun.position.copy(SUN_DIR).multiplyScalar(520).add(f);
  }

  newSeed() { return (Math.random() * 1e9) | 0; }

  async init() {
    this.world.reset(this.newSeed());
    this.player.group.visible = false;
    this.menuPos.set(0, 0, 0);
    this.ui.showScreen('menu');
    this.renderer.setAnimationLoop(() => this.frame());
    await this.loadProfile();
  }

  async loadProfile() {
    this.ui.setConnection('loading');
    try {
      this.applyProfile(await api.getMe());
      this.ui.setConnection('ok');
    } catch (e) {
      this.ui.setConnection('error', e.message);
      return;
    }
    await this.ensureConsent();
    this.engageMenu();
  }

  ensureConsent() {
    if (this.consentPending) return this.consentPending;
    this.consentPending = (async () => {
      await this.ui.modalsClosed();
      const consent = this.profile?.consent;
      if (consent && !consent.decided) await this.ui.askConsent(consent);
      this.startSession();
    })().finally(() => { this.consentPending = null; });
    return this.consentPending;
  }

  startSession(force = false) {
    const p = this.profile;
    if (!p?.consent?.stats || (!force && this.sessionUser === p.userId)) return;
    this.sessionUser = p.userId;
    api.startSession(collectContext());
  }

  applyProfile(p) {
    this.profile = p;
    this.ui.setProfile(p);
    this.player.setLoadout(p.equipped);
    this.showSessionNotice();
  }

  showSessionNotice() {
    if (!api.takeSessionNotice()?.wasGuest) return false;
    const hours = ACCOUNT.guestRetentionHours;
    this.ui.showNotice(`Dein Gast-Spielstand wurde gelöscht, weil du länger als ${hours} Stunden nicht gespielt hast. ` +
      'Du startest mit einem neuen Spielstand. Registriere dich, damit dein Fortschritt gesichert bleibt.');
    this.ensureConsent();
    return true;
  }

  async checkSession() {
    if (!this.showSessionNotice()) return;
    try { this.applyProfile(await api.getMe()); } catch (e) {}
  }

  async engage(placement, facts = {}) {
    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), ENGAGE_TIMEOUT_MS); });
    const request = api.engage(placement, { hour: new Date().getHours(), newHighscore: false, newItem: false, ...facts })
      .catch(() => null);
    const d = await Promise.race([request, timeout]);
    clearTimeout(timer);
    if (d === null) request.then((late) => this.dropUnshown(late));
    return d;
  }

  dropUnshown(d, shown = null) {
    for (const entry of [d?.interstitial, d?.nudge]) {
      if (entry && entry !== shown) api.engageOutcome(entry.id, 'dropped');
    }
  }

  inMenu() {
    return this.state === 'menu' && this.ui.current === 'menu' && !this.ui.blocked;
  }

  async engageMenu() {
    if (this.menuEngaged || !this.inMenu()) return;
    this.menuEngaged = true;
    const d = await this.engage('menu');
    const nudge = this.inMenu() ? d?.nudge : null;
    this.dropUnshown(d, nudge);
    if (nudge && await this.ui.showNudge(nudge) === 'clicked') this.ui.openAccount('signup');
  }

  async slotNudge() {
    const d = await this.engage('slot_item', { newItem: true });
    const nudge = !this.ui.blocked && ['slots', 'roulette'].includes(this.ui.current) ? d?.nudge : null;
    this.dropUnshown(d, nudge);
    return !!nudge && await this.ui.showNudge(nudge) === 'clicked';
  }

  async leaveGameOver(next) {
    if (this.leaving || this.state !== 'dead' || this.ui.blocked) return;
    this.leaving = true;
    let signup = false;
    try {
      const d = await this.engage('gameover', { newHighscore: this.lastNewHighscore });
      const shown = d?.interstitial ?? d?.nudge ?? null;
      this.dropUnshown(d, shown);
      if (d?.interstitial) {
        await showInterstitial(this.ui, d.interstitial);
        this.adAwaitingPlay = { id: d.interstitial.id, until: performance.now() + ADS.interstitial.continueSeconds * 1000 };
      } else if (d?.nudge) {
        signup = await this.ui.showNudge(d.nudge) === 'clicked';
      }
    } finally {
      this.leaving = false;
    }
    if (signup) {
      this.toMenu();
      this.ui.openAccount('signup');
    } else if (next === 'retry') {
      this.startRun();
    } else {
      this.toMenu();
      if (next === 'slots') this.ui.openSlots();
      if (next === 'roulette') this.ui.openRoulette();
    }
  }

  startRun() {
    if (!this.profile) return;
    audio.ensure();
    this.clearDebris();
    this.world.reset(this.newSeed());
    this.player.reset(this.world.terrain);
    this.run = {
      time: 0, distance: 0, coins: 0, style: 0, tunnels: 0,
      mult: 1, maxMult: 1, nearTime: 0, farTime: 0,
      coinsByType: { bronze: 0, silver: 0, gold: 0, diamond: 0 },
      powerCoins: 0, used: noPowerups(), active: {}, grace: 0, jetSpawnZ: 0,
      cause: '',
      afterAd: this.adAwaitingPlay && performance.now() <= this.adAwaitingPlay.until ? this.adAwaitingPlay.id : null,
    };
    this.adAwaitingPlay = null;
    this.lastRunId = null;
    this.lastNewHighscore = false;
    this.state = 'playing';
    this.syncEffects();
    this.ui.showScreen('hud');
    this.ui.updatePowerbar(this.powerupState());
    this.ui.showHint();
    this.snapCamera();
    api.trackEvent('run_start');
  }

  available(kind) {
    return (this.profile?.powerups?.[kind] ?? 0) - (this.run?.used[kind] ?? 0);
  }

  powerupState() {
    const r = this.run;
    return POWERUP_ORDER.map((kind) => ({
      kind,
      count: this.available(kind),
      active: r?.active[kind] > 0 ? r.active[kind] / POWERUPS[kind].seconds : 0,
    }));
  }

  activatePowerup(kind) {
    const r = this.run;
    if (this.state !== 'playing' || !POWERUPS[kind] || r.active[kind] > 0 || this.available(kind) <= 0) return;
    r.used[kind]++;
    r.active[kind] = POWERUPS[kind].seconds;
    if (kind === 'jetpack') {
      const p = this.player;
      p.startJet(jetTrack(this.world.terrain, p.pos.x, p.pos.z, p.pace));
      r.jetSpawnZ = p.pos.z - POWERUPS.jetpack.coinStart * p.pace;
      this.shake = Math.max(this.shake, 0.5);
    }
    this.syncEffects();
    this.ui.banner(`${POWERUPS[kind].icon} ${POWERUPS[kind].label.toUpperCase()}!`, 'power');
    this.ui.updatePowerbar(this.powerupState());
    audio.powerup(kind);
    api.trackEvent('powerup_use', { kind });
  }

  syncEffects() {
    const a = this.run?.active ?? {};
    this.player.setEffects({
      jetpack: a.jetpack > 0, shield: a.shield > 0, magnet: a.magnet > 0, grace: (this.run?.grace ?? 0) > 0,
    });
  }

  tickPowerups(dt) {
    const r = this.run;
    let changed = false;
    for (const kind of POWERUP_ORDER) {
      if (!(r.active[kind] > 0)) continue;
      const track = kind === 'jetpack' && this.player.track;
      r.active[kind] = track ? Math.max(0, (this.player.pos.z - track.z1) / track.speed) : r.active[kind] - dt;
      if (r.active[kind] <= 0) {
        r.active[kind] = 0;
        changed = true;
        if (kind === 'jetpack') this.player.endJet();
        if (kind === 'jetpack' || kind === 'shield') r.grace = POWERUP_RULES.graceSeconds;
        audio.powerdown();
      }
    }
    if (r.grace > 0) {
      r.grace -= dt;
      if (r.grace <= 0) { r.grace = 0; changed = true; }
    }
    if (changed) this.syncEffects();
    if (r.active.jetpack > 0) this.spawnJetCoins();
  }

  spawnJetCoins() {
    const r = this.run, p = this.player, t = p.track;
    if (!t) return;
    const lanes = jetLanes(), lead = POWERUPS.jetpack.coinLead * p.pace;
    while (r.jetSpawnZ > p.pos.z - lead && r.jetSpawnZ > t.z1 + 2) {
      const z = r.jetSpawnZ, x = trackX(t, z), y = trackY(t, z);
      for (const dx of lanes) this.world.addCoinAt('gold', x + dx, y, z);
      r.jetSpawnZ -= t.spacing;
    }
  }

  smashed(entity) {
    const p = this.player;
    this.world.smash(entity, p.pos, 0.9);
    this.spawnDebris(p.pos, true);
    this.shake = Math.max(this.shake, 0.7);
    const s = this.toScreen(p.pos);
    this.ui.popup('BOOM!', s.x, s.y - 40, 'boom');
    this.ui.flash();
    audio.boom();
  }

  score() {
    const r = this.run;
    return Math.floor(r.distance + r.style + r.tunnels * TUNNEL_BONUS);
  }

  crash(cause) {
    if (this.state !== 'playing') return;
    this.state = 'crashing';
    this.crashTimer = 1.1;
    this.run.cause = cause;
    this.player.group.visible = false;
    this.player.setEffects({});
    this.spawnDebris(this.player.pos);
    this.shake = 1;
    audio.crash();
    audio.setWind(0);
    this.ui.flash();
    this.ui.setVignette(0);
  }

  async endRun() {
    const r = this.run;
    const payload = {
      distance: Math.floor(r.distance),
      score: this.score(),
      coins: r.coins,
      duration: +r.time.toFixed(2),
      maxMultiplier: r.maxMult,
      tunnels: r.tunnels,
      cause: r.cause,
      coinsByType: r.coinsByType,
      powerCoins: r.powerCoins,
      powerups: r.used,
    };
    let res = null, error = null;
    try { res = await api.submitRun(payload); } catch (e) { error = e.message; }
    if (res) {
      this.lastRunId = res.runId;
      this.lastNewHighscore = !!res.newHighscore;
      this.applyProfile(res.profile);
    }
    if (r.afterAd) api.engageOutcome(r.afterAd, 'continued');
    await this.checkSession();
    api.trackEvent('run_end', { accepted: !!res, duration: payload.duration, distance: payload.distance, cause: payload.cause });
    this.state = 'dead';
    this.ui.showGameOver(payload, res, error);
  }

  async doubleCoins() {
    const runId = this.lastRunId;
    if (!runId || this.leaving) return;
    api.trackEvent('rewarded_ad_start', { placement: 'double_coins' });
    const watched = await showRewardedAd(this.ui);
    if (!watched) return;
    try {
      const res = await api.claimDouble(runId);
      this.applyProfile(res.profile);
      this.ui.markDoubled(res.profile);
      api.trackEvent('rewarded_ad_complete', { placement: 'double_coins' });
    } catch (e) { this.ui.doubleFailed(e.message); }
    await this.checkSession();
  }

  toMenu() {
    this.state = 'menu';
    this.player.group.visible = false;
    this.player.trails.forEach((t) => t.reset());
    this.menuPos.copy(this.player.pos);
    this.ui.showScreen('menu');
    audio.setWind(0);
  }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    this.t += dt;
    if (this.state === 'playing') this.updatePlaying(dt);
    else if (this.state === 'menu') this.updateMenu(dt);
    else {
      if (this.state === 'crashing') {
        this.crashTimer -= dt;
        if (this.crashTimer <= 0) { this.state = 'ending'; this.endRun(); }
      }
      this.world.update(dt, this.t, this.player.pos);
      this.player.updateTrails(this.t);
    }
    this.updateDebris(dt);
    this.updateCamera(dt);
    if (this.state === 'menu') this.updateShowcase(dt);
    this.sky.position.copy(this.camera.position);
    this.updateLight();
    this.atmosphere.update(this.camera, this.world.terrain, this.t);
    const soft = this.state === 'menu' && (this.ui.current === 'menu' || this.ui.current === 'garage');
    if (soft || this.softLayer) {
      const layer = soft ? FRONT_LAYER : 0;
      this.player.group.traverse((o) => o.layers.set(layer));
      this.softLayer = soft;
    }
    const look = this.player.bodyKey + this.player.suit.id;
    if (look !== this.warmLook) this.warmup(look);
    if (soft) this.backdrop.render(this.scene, this.camera, this.player.group.visible);
    else if (this.post) this.post.render();
    else this.renderer.render(this.scene, this.camera);
  }

  warmup(look) {
    const p = this.player, f = this.menuPos;
    const samples = this.warmLook === undefined ? this.world.samples(f.z - 70) : null;
    this.warmLook = look;
    if (samples) this.scene.add(samples.group);
    const layers = [], culled = [];
    p.group.traverse((o) => { layers.push([o, o.layers.mask]); o.layers.set(0); });
    for (const root of samples ? [p.group, samples.group] : [p.group]) root.traverse((o) => { culled.push([o, o.frustumCulled]); o.frustumCulled = false; });
    const shown = [p.group, p.model, p.flame, p.bubble, p.magnetRing, p.shadow, ...p.trails.map((t) => t.mesh)].map((o) => [o, o.visible]);
    const at = p.group.position.clone();
    p.group.position.set(f.x, f.y, f.z - 30);
    for (const [o] of shown) o.visible = true;
    if (this.post) this.post.render();
    else this.renderer.render(this.scene, this.camera);
    for (const [o, v] of shown) o.visible = v;
    p.group.position.copy(at);
    for (const [o, m] of layers) o.layers.mask = m;
    for (const [o, c] of culled) o.frustumCulled = c;
    if (samples) {
      this.scene.remove(samples.group);
      samples.dispose();
    }
  }

  updatePlaying(dt) {
    const p = this.player, r = this.run;
    p.pace = 1 + DIFFICULTY.pace * Math.min(DIFFICULTY.max, r.distance / (DIFFICULTY.rampChunks * CHUNK_LENGTH));
    p.update(dt, this.input.update(dt), this.world.terrain, this.t);
    this.world.update(dt, this.t, p.pos);
    r.time += dt;
    r.distance = Math.max(r.distance, -p.pos.z);
    this.tickPowerups(dt);
    const jet = r.active.jetpack > 0, shield = r.active.shield > 0, grace = r.grace > 0;

    if (p.clearance < 0.7) {
      if (!(shield || grace || jet)) return this.crash('Bodenkontakt');
      p.bounce(this.world.terrain);
      this.shake = Math.max(this.shake, 0.4);
    }
    const hit = this.world.hitEntity(p.pos, 0.9);
    if (hit) {
      if (shield) this.smashed(hit.entity);
      else if (!(jet || grace)) return this.crash(hit.cause);
    }

    const arch = this.world.archState(p.pos);
    if (arch.passed > 0) {
      r.tunnels += arch.passed;
      this.ui.banner(`DURCHFLUG! +${TUNNEL_BONUS}`, 'gold');
      audio.bonus();
    }

    const near = !jet && (p.clearance < MULTIPLIER.nearDistance || arch.inside);
    if (jet) {
      r.farTime = 0;
    } else if (near) {
      r.nearTime += dt;
      r.farTime = 0;
      r.style += dt * STYLE_PER_SECOND * r.mult;
      if (r.nearTime >= MULTIPLIER.stepSeconds) {
        r.nearTime -= MULTIPLIER.stepSeconds;
        if (r.mult < MULTIPLIER.max) {
          r.mult++;
          r.maxMult = Math.max(r.maxMult, r.mult);
          this.ui.banner(`x${r.mult}`, 'mult');
          audio.bonus();
        } else r.nearTime = MULTIPLIER.stepSeconds;
      }
    } else {
      r.nearTime = Math.max(0, r.nearTime - dt * 0.5);
      if (p.clearance > MULTIPLIER.resetDistance) {
        r.farTime += dt;
        if (r.farTime > MULTIPLIER.resetSeconds && r.mult > 1) {
          r.mult = 1; r.nearTime = 0;
          this.ui.banner('Multiplikator weg', 'lost');
          audio.lost();
        }
      } else r.farTime = 0;
    }

    this.world.collect(p.pos, (coin) => {
      const v = COIN_TYPES[coin.type].value * r.mult;
      r.coins += v;
      r.coinsByType[coin.type]++;
      const s = this.toScreen(coin.mesh.position);
      this.ui.popup(`+${v}`, s.x, s.y, coin.type);
      audio.coin(coin.type, r.mult);
    }, r.active.magnet > 0 ? POWERUPS.magnet.radius : 0, dt);

    this.world.collectPower(p.pos, (coin) => {
      r.powerCoins++;
      const s = this.toScreen(coin.mesh.position);
      this.ui.popup('+1 ⚡', s.x, s.y, 'power');
      this.ui.banner('⚡ POWERUP-MÜNZE!', 'power');
      audio.powerCoin();
    });

    audio.setWind(clamp((p.speed - 15) / 70, 0, 1) * (p.clearance < 12 ? 1.25 : 1));
    this.ui.updateHud({
      distance: r.distance, coins: r.coins, score: this.score(), speed: p.speed,
      mult: r.mult, multProgress: r.mult >= MULTIPLIER.max ? 1 : r.nearTime / MULTIPLIER.stepSeconds,
      near: near ? clamp(1 - p.clearance / MULTIPLIER.nearDistance, 0.25, 1) : 0,
      powerCoins: r.powerCoins,
    });
    this.ui.updatePowerbar(this.powerupState());
  }

  updateMenu(dt) {
    const T = this.world.terrain;
    this.menuPos.z -= 22 * dt;
    this.menuPos.x = T.centerX(this.menuPos.z);
    this.menuPos.y = T.base(this.menuPos.z) + 50;
    this.world.update(dt, this.t, this.menuPos);
  }

  bindShowcaseDrag() {
    for (const id of ['menu', 'garage']) {
      const el = document.getElementById(id);
      el.addEventListener('pointerdown', (e) => {
        if (e.target !== el || !this.showOn || e.button !== 0) return;
        this.showDrag = { id: e.pointerId, x: e.clientX, t: performance.now(), v: 0 };
        this.showVel = 0;
        el.setPointerCapture(e.pointerId);
        el.classList.add('grabbing');
      });
      el.addEventListener('pointermove', (e) => {
        const d = this.showDrag;
        if (!d || d.id !== e.pointerId) return;
        const now = performance.now(), turn = (e.clientX - d.x) * 0.01;
        this.showSpin += turn;
        d.v = d.v * 0.5 + (turn / Math.max(0.008, (now - d.t) / 1000)) * 0.5;
        d.x = e.clientX;
        d.t = now;
      });
      const end = (e) => {
        const d = this.showDrag;
        if (!d || d.id !== e.pointerId) return;
        this.showVel = performance.now() - d.t > 90 ? 0 : clamp(d.v, -12, 12);
        this.showDrag = null;
        el.classList.remove('grabbing');
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    }
  }

  updateShowcase(dt) {
    const p = this.player, screen = this.ui.current;
    const card = screen === 'menu' || screen === 'garage' ? document.querySelector(`#${screen} .card`) : null;
    const box = card?.getBoundingClientRect(), view = this.renderer.domElement.getBoundingClientRect();
    const room = box ? view.right - box.right : 0;
    this.showOn = !!box && box.width > 0 && room >= 260;
    if (!this.showOn) {
      p.hideShowcase();
      return;
    }
    if (!this.showDrag) {
      this.showVel += ((this.calm ? 0 : SHOW_SPIN) - this.showVel) * (1 - Math.exp(-dt * 1.2));
      this.showSpin += this.showVel * dt;
    }
    const px = box.right + room * 0.5, py = view.top + view.height * 0.5;
    const dir = (this._showDir ||= new THREE.Vector3()).set(((px - view.left) / view.width) * 2 - 1, -((py - view.top) / view.height) * 2 + 1, 0.5);
    this.camera.updateMatrixWorld();
    dir.unproject(this.camera).sub(this.camera.position).normalize();
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)), tanH = tanV * (view.width / view.height);
    const size = p.showSize();
    const dist = clamp(Math.max(size.height / (0.5 * 2 * tanV), size.width / (((room * 0.6) / view.width) * 2 * tanH)), 4, 60);
    p.showcase((this._showPos ||= new THREE.Vector3()).copy(this.camera.position).addScaledVector(dir, dist), this.camera, this.showSpin, this.t);
  }

  snapCamera() {
    this.desiredCam(this.camPos, this.camLook);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  desiredCam(pos, look) {
    const T = this.world.terrain;
    if (this.state === 'menu') {
      const z = this.menuPos.z, az = z - 90;
      pos.copy(this.menuPos);
      look.set(T.centerX(az), T.base(az) + 22, az);
      return;
    }
    const p = this.player;
    const f = p.forwardH(this._camF || (this._camF = new THREE.Vector3()));
    pos.copy(p.pos).addScaledVector(f, -9.5);
    pos.y += 3.4 - p.pitch * 3;
    const ground = T.height(pos.x, pos.z) + 2.5;
    if (pos.y < ground) pos.y = ground;
    look.copy(p.pos).addScaledVector(f, 14);
    look.y += -1 + p.pitch * 6;
  }

  updateCamera(dt) {
    const k = 1 - Math.exp(-dt * (this.state === 'menu' ? 2 : 7));
    const look = this._lookTarget || (this._lookTarget = new THREE.Vector3());
    this.desiredCam(this._v, look);
    this.camPos.lerp(this._v, k);
    this.camLook.lerp(look, k);

    this.shake = Math.max(0, this.shake - dt * 1.8);
    let s = this.shake * 0.9;
    if (this.state === 'playing' && this.player.clearance < 6) s += 0.06 * (this.player.speed / 60);
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * s,
      this.camPos.y + (Math.random() - 0.5) * s,
      this.camPos.z + (Math.random() - 0.5) * s,
    );
    this.camera.lookAt(this.camLook);
    if (this.state === 'playing') this.camera.rotateZ(this.player.roll * 0.25);

    const fov = this.state === 'menu' ? 62 : clamp(64 + (this.player.speed - 30) * 0.45, 62, 92);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 3);
      this.camera.updateProjectionMatrix();
    }
  }

  toScreen(v) {
    const p = this._v.copy(v).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
  }

  spawnDebris(at, rock = false) {
    const p = this.player;
    const f = p.forwardH(new THREE.Vector3());
    const geo = rock ? (this.rockGeo ||= new THREE.BoxGeometry(0.9, 0.9, 0.9)) : (this.bitGeo ||= new THREE.BoxGeometry(0.35, 0.35, 0.35));
    if (!this.rockMat) this.rockMat = new THREE.MeshStandardMaterial({ color: '#8a8178', roughness: 1, flatShading: true });
    if (!this.fireMat) this.fireMat = new THREE.MeshBasicMaterial({ color: '#ffb020' });
    for (let i = 0; i < (rock ? 26 : 18); i++) {
      const mat = rock ? (i % 3 ? this.rockMat : this.fireMat) : (i % 3 ? p.suitMat : p.accentMat);
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(at);
      const v = f.clone().multiplyScalar(p.speed * 0.3).add(new THREE.Vector3(
        (Math.random() - 0.5) * 14, Math.random() * 10, (Math.random() - 0.5) * 14));
      this.scene.add(m);
      this.debris.push({ m, v });
    }
  }

  updateDebris(dt) {
    if (!this.debris.length) return;
    const T = this.world.terrain;
    if (this.debris.length > 160) {
      for (const d of this.debris.splice(0, this.debris.length - 160)) this.scene.remove(d.m);
    }
    for (const d of this.debris) {
      d.v.y -= 20 * dt;
      d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += dt * 5; d.m.rotation.y += dt * 4;
      const g = T.height(d.m.position.x, d.m.position.z) + 0.2;
      if (d.m.position.y < g) { d.m.position.y = g; d.v.multiplyScalar(0.3); d.v.y = Math.abs(d.v.y); }
    }
  }

  clearDebris() {
    for (const d of this.debris) this.scene.remove(d.m);
    this.debris = [];
  }
}
