import { ITEMS, getItem, itemsByCategory, CATEGORIES } from '../shared/items.js';
import {
  RARITIES, RARITY_ORDER, START_COINS, ACCOUNT, SLOT, PRIVACY, POWERUPS, POWERUP_ORDER, ROULETTE,
} from '../shared/economy.js';
import { api } from '../api/index.js';
import { audio } from '../game/audio.js';
import { portrait, cachedPortrait } from '../game/portraits.js';
import { privacyHtml } from './privacy.js';
import { pocketColor, isPowerSymbol, MIN_CHIP, itemTier, itemChance, rouletteFee } from '../shared/slots.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['menu', 'hud', 'gameover', 'slots', 'roulette', 'garage', 'account'];
const DEFAULT_ITEM_COUNT = ITEMS.filter((i) => i.default).length;
const fmt = (n) => Math.floor(n).toLocaleString('de-CH');
const rand = (a, b) => a + Math.random() * (b - a);
const isTyping = (el) => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
const SPIN_MS = { base: 1100, step: 480, tension: 1800 };
const LOSE_LINES = ['Leider nichts.', 'Niete – nochmal?', 'Knapp daneben ist auch vorbei.', 'Diesmal nicht.'];
const CHIP_COLORS = { 10: '#3fa7ff', 25: '#16a35a', 50: '#ff7a1a', 100: '#1d2633', 250: '#b46cff', 500: '#d6262f' };
const COLOR_NAMES = { red: 'Rot', black: 'Schwarz', green: 'Grün' };
const BET_ORDER = ['dozen1', 'dozen2', 'dozen3', 'low', 'even', 'red', 'black', 'odd', 'high'];
const FIGURE_STAKE = ROULETTE.itemTiers.filter((t) => t.weights.mythic).reduce((m, t) => Math.min(m, t.min), Infinity);
const betKey = (bet, at = null) => `${bet}:${at}`;
const NUMBER_ROWS = [3, 2, 1].map((row) => Array.from({ length: 12 }, (_, c) => c * 3 + row));
const PARTY_MS = 7500;
const SVG_NS = 'http://www.w3.org/2000/svg';
const DUDE_SVG = '<svg viewBox="0 0 64 40" width="64" height="40" aria-hidden="true">' +
  '<path d="M6 20 L32 5 L56 18 L32 27 Z" fill="#ff7a1a" stroke="#1d2633" stroke-width="2" stroke-linejoin="round"/>' +
  '<rect x="24" y="16" width="24" height="7" rx="3.5" fill="#1d2633"/>' +
  '<circle cx="52" cy="19" r="6.5" fill="#f4f4f4" stroke="#1d2633" stroke-width="2"/>' +
  '<rect x="48.5" y="16.2" width="10" height="3.8" rx="1.6" fill="#13202e"/>' +
  '<path d="M44 26 q4 4 9 0" stroke="#1d2633" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]';
const AD_TEXT = {
  rewarded: { title: 'Werbung läuft …', note: 'Platzhalter – hier kommt später das Rewarded Ad' },
  interstitial: { title: 'Kurze Werbepause …', note: 'Platzhalter – hier kommt später das Interstitial Ad' },
};
const NUDGE_TEXT = {
  item: 'Glückwunsch zum neuen Item!',
  highscore: 'Neuer Highscore, stark geflogen!',
  return: 'Schön, dass du wieder da bist!',
  progress: 'Du hast schon einiges erspielt.',
};
const nudgeText = (reason) => `${NUDGE_TEXT[reason] ?? NUDGE_TEXT.progress} Als Gast wird dein Spielstand mit Münzen und Items ` +
  `nach ${ACCOUNT.guestRetentionHours} Stunden ohne Spiel gelöscht. Registriere dich, um ihn zu sichern.`;

const SUIT_BG = {
  chevron: (i) => `repeating-linear-gradient(135deg, ${i.color} 0 8px, ${i.accent} 8px 12px)`,
  ice: (i) => `linear-gradient(160deg, #e6f6ff, ${i.color} 60%, #3d8fc4)`,
  camo: (i) => `radial-gradient(circle at 30% 35%, ${i.accent} 0 18%, transparent 19%), radial-gradient(circle at 70% 65%, #2c5a35 0 20%, transparent 21%), radial-gradient(circle at 62% 24%, #8a9a5b 0 13%, transparent 14%), ${i.color}`,
  stars: (i) => `radial-gradient(circle at 30% 40%, #fff 0 1.5px, transparent 2px), radial-gradient(circle at 66% 30%, #fff 0 1px, transparent 1.5px), radial-gradient(circle at 55% 70%, ${i.accent} 0 1.5px, transparent 2px), radial-gradient(circle at 74% 56%, #fff6d0 0 5px, transparent 6px), linear-gradient(180deg, #3a4380, ${i.color}, #121638)`,
  feathers: (i) => `repeating-radial-gradient(circle at 50% 0, ${i.color} 0 6px, #ffb3d1 6px 8px)`,
  swiss: (i) => `linear-gradient(#fff, #fff) center / 46% 14% no-repeat, linear-gradient(#fff, #fff) center / 14% 46% no-repeat, ${i.color}`,
  tiger: (i) => `repeating-linear-gradient(100deg, ${i.color} 0 7px, ${i.accent} 7px 10px, ${i.color} 10px 16px)`,
  carbon: (i) => `radial-gradient(circle, transparent 0 52%, ${i.color} 53%), repeating-conic-gradient(#2b3138 0 25%, #3c444d 0 50%) 0 0 / 8px 8px`,
  circuit: (i) => `linear-gradient(90deg, transparent 44%, ${i.color} 44% 52%, transparent 52%), linear-gradient(0deg, transparent 58%, ${i.color} 58% 65%, transparent 65%), #0c120a`,
  lava: () => 'radial-gradient(circle at 35% 40%, #ffd04d 0 6%, #ff7a1a 7% 14%, transparent 16%), radial-gradient(circle at 70% 65%, #ff7a1a 0 8%, transparent 10%), linear-gradient(135deg, #2a1712, #140b09)',
  eagle: (i) => `repeating-radial-gradient(circle at 50% 120%, #fff0b0 0 4px, ${i.color} 4px 8px, #b8800f 8px 10px)`,
  aurora: (i) => `linear-gradient(180deg, transparent 18%, ${i.color} 45%, rgba(110, 90, 255, 0.85) 66%, transparent 86%), ${i.accent}`,
};

export function swatch(item, big = false) {
  let bg;
  if (item.category === 'character') {
    const cls = ['swatch', 'character', item.rarity, big ? 'big' : ''].join(' ');
    return `<span class="${cls}" style="--sw:${item.color};background:radial-gradient(circle at 35% 30%, rgba(255,255,255,0.45), transparent 55%), ${item.color}"><i>${item.icon}</i></span>`;
  }
  if (item.category === 'suit') bg = (SUIT_BG[item.pattern] ?? SUIT_BG.chevron)(item);
  else if (item.rainbow) bg = 'linear-gradient(90deg,#ff4d6d,#ffb020,#ffe14d,#4dff88,#4dc3ff,#9b5cff)';
  else bg = `linear-gradient(90deg, ${item.color}, ${item.color2 || item.color})`;
  const cls = ['swatch', item.category, big ? 'big' : '', item.metal ? 'metal' : '', item.glow ? 'glow' : ''].join(' ');
  return `<span class="${cls}" style="background:${bg};--sw:${item.color}"></span>`;
}

export class UI {
  constructor() {
    this.current = 'menu';
    this.profile = null;
    this.garageCat = 'suit';
    this.spinning = false;
    this.autoSpin = false;
    this.lastMult = 1;
    this.accountMode = 'signup';
    this.accountBusy = false;
    this.modals = [];
    this.idleWaiters = [];
    this.consentDone = null;
    this.consentBusy = false;
    this.deleteBusy = false;
    this.nudgeDone = null;
    document.getElementById('ui').addEventListener('touchstart', () => {}, { passive: true });
    this.el = {
      vignette: $('vignette'), flash: $('flash'), popups: $('popups'), banner: $('banner'),
      dist: $('hud-dist'), coins: $('hud-coins'), score: $('hud-score'), speed: $('hud-speed'),
      mult: $('hud-mult'), multValue: $('hud-mult-value'), multFill: $('hud-mult-fill'), hint: $('hud-hint'),
    };
    $('spin-cost').textContent = `${SLOT.cost} ⚡`;
    $('account-guest-note').textContent =
      `Als Gast wird dein Spielstand nach ${ACCOUNT.guestRetentionHours} Stunden ohne Spiel gelöscht. Registriere dich, um ihn zu sichern.`;
    const age = PRIVACY.personalMinAge;
    $('consent-adult-label').textContent = `Ich bin ${age} Jahre oder älter`;
    $('consent-personal-desc').textContent =
      `Werbepausen und Hinweise passend zu deinem Spielverhalten. Nur mit Statistik und ab ${age} Jahren.`;
    $('privacy-text').innerHTML = privacyHtml();
    this.slotMachine = null;
    this.renderInventory();
    this.buildPowerbar();
    this.rouletteSpinning = false;
    this.wheel = null;
    this.rBets = new Map();
    this.rSteps = [];
    this.rChip = ROULETTE.chips[0];
    this.rHistory = [];
    this.buildTable();
    this.logoTaps = [];
  }

  bind(game) {
    this.game = game;
    $('btn-play').onclick = () => game.startRun();
    $('btn-retry').onclick = () => game.leaveGameOver('retry');
    $('btn-menu').onclick = () => game.leaveGameOver('menu');
    $('btn-slots').onclick = () => this.openSlots();
    $('btn-go-slots').onclick = () => game.leaveGameOver('slots');
    $('btn-go-roulette').onclick = () => game.leaveGameOver('roulette');
    $('btn-garage').onclick = () => this.openGarage();
    $('btn-roulette').onclick = () => this.openRoulette();
    $('btn-roulette-spin').onclick = () => this.spinRoulette();
    $('logo').onclick = () => this.logoTap();
    $('powerbar').addEventListener('click', (e) => {
      const b = e.target.closest('.pu');
      if (b) game.activatePowerup(b.dataset.kind);
    });
    $('btn-spin').onclick = () => this.spin();
    $('btn-autospin').onclick = () => this.setAutoSpin(!this.autoSpin);
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || e.repeat || this.blocked || isTyping(e.target)) return;
      if (this.current === 'slots') { e.preventDefault(); this.spin(); }
      if (this.current === 'roulette') { e.preventDefault(); this.spinRoulette(); }
    });
    document.addEventListener('keydown', (e) => this.modalKey(e));
    document.addEventListener('focusin', (e) => {
      const top = this.modals.at(-1);
      if (top && !top.element.contains(e.target)) this.focusModal(top.element);
    });
    $('btn-double').onclick = () => { $('btn-double').disabled = true; game.doubleCoins(); };
    $('btn-account').onclick = () => this.openAccount();
    $('btn-notice-ok').onclick = () => this.closeNotice();
    $('btn-nudge-save').onclick = () => this.nudgeDone?.('clicked');
    $('btn-nudge-later').onclick = () => this.nudgeDone?.('dismissed');
    $('btn-reconnect').onclick = () => game.loadProfile();
    $('btn-logout').onclick = () => this.logout();
    $('account-form').onsubmit = (e) => { e.preventDefault(); this.submitAccount(); };
    $('btn-privacy').onclick = () => this.showPrivacy();
    $('btn-consent-privacy').onclick = () => this.showPrivacy();
    $('btn-privacy-close').onclick = () => this.closePrivacy();
    $('consent-stats').onchange = () => this.syncConsentSwitches();
    $('consent-adult').onchange = () => this.syncConsentSwitches();
    $('btn-consent-reject').onclick = () => this.saveConsent({ stats: false, personal: false });
    $('btn-consent-save').onclick = () => this.saveConsent({ stats: $('consent-stats').checked, personal: $('consent-personal').checked });
    $('btn-consent-all').onclick = () => this.saveConsent({ stats: true, personal: true });
    $('btn-consent-edit').onclick = () => this.askConsent(this.profile?.consent);
    $('btn-delete-open').onclick = () => this.openDelete();
    $('btn-delete-cancel').onclick = () => this.closeDelete();
    $('delete-form').onsubmit = (e) => { e.preventDefault(); this.deleteAccount(); };
    document.querySelectorAll('[data-back]').forEach((b) => { b.onclick = () => this.showScreen('menu'); });
    document.querySelectorAll('#garage .tab').forEach((t) => {
      t.onclick = () => {
        this.garageCat = t.dataset.cat;
        document.querySelectorAll('#garage .tab').forEach((x) => x.classList.toggle('active', x === t));
        this.renderGarage();
      };
    });
    document.querySelectorAll('#account .tab').forEach((t) => {
      t.onclick = () => this.setAccountMode(t.dataset.mode);
    });
    document.addEventListener('pointerdown', () => audio.ensure(), { once: true });
    document.addEventListener('keydown', () => audio.ensure(), { once: true });
  }

  showScreen(name) {
    for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
    if (name !== 'roulette') this.wheel?.stop();
    if (name !== 'slots') {
      this.slotMachine?.stop();
      this.setAutoSpin(false);
    }
    this.current = name;
    if (name !== 'hud') {
      this.setVignette(0);
      api.trackEvent('screen_view', { screen: name });
    }
  }

  setConnection(state, message = '') {
    const ready = state === 'ok';
    for (const id of ['btn-play', 'btn-slots', 'btn-roulette', 'btn-garage', 'btn-account']) $(id).disabled = !ready;
    $('menu-error').textContent = state === 'error' ? message : '';
    $('menu-error').classList.toggle('hidden', state !== 'error');
    $('btn-reconnect').classList.toggle('hidden', state !== 'error');
  }

  setProfile(p) {
    this.profile = p;
    $('menu-user').textContent = p.username || 'Gast';
    $('menu-coins').textContent = fmt(p.coins);
    $('menu-best').textContent = fmt(p.highscore);
    $('menu-power').textContent = fmt(p.powerCoins ?? 0);
    $('slot-badge').classList.toggle('hidden', (p.powerCoins ?? 0) < SLOT.cost);
    $('roulette-badge').classList.toggle('hidden', p.coins < MIN_CHIP);
    if (!this.spinning) {
      $('slot-coins').textContent = fmt(p.powerCoins ?? 0);
      this.setSlotControls(true);
      this.renderInventory();
    }
    if (!this.rouletteSpinning) {
      $('roulette-coins').textContent = fmt(p.coins);
      this.syncTable();
    }
    this.syncBackHints();
  }

  syncBackHints() {
    const p = this.profile;
    if (!p) return;
    const slotsBack = document.querySelector('#slots .icon-back');
    const rouletteBack = document.querySelector('#roulette .icon-back');
    slotsBack.classList.toggle('nudge', !this.spinning && (p.powerCoins ?? 0) < SLOT.cost);
    rouletteBack.classList.toggle('nudge', !this.rouletteSpinning && p.coins < MIN_CHIP);
  }

  buildPowerbar() {
    $('powerbar').replaceChildren(...POWERUP_ORDER.map((kind, i) => {
      const pu = POWERUPS[kind];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pu';
      b.dataset.kind = kind;
      b.style.setProperty('--pc', pu.color);
      b.setAttribute('aria-label', `${pu.label} aktivieren (Taste ${i + 1})`);
      b.innerHTML = `<span>${pu.icon}</span><span class="pu-count">0</span><span class="pu-key">${i + 1}</span>`;
      return b;
    }));
  }

  updatePowerbar(state) {
    for (const s of state) {
      const b = $('powerbar').querySelector(`[data-kind="${s.kind}"]`);
      b.querySelector('.pu-count').textContent = s.count;
      b.classList.toggle('on', s.active > 0);
      b.classList.toggle('ready', s.active === 0 && s.count > 0);
      b.style.setProperty('--p', s.active.toFixed(3));
      b.disabled = s.active === 0 && s.count <= 0;
    }
  }

  showHint() {
    const h = this.el.hint;
    h.classList.remove('fade');
    clearTimeout(this._hintT);
    this._hintT = setTimeout(() => h.classList.add('fade'), 4500);
  }

  updateHud(h) {
    this.el.dist.textContent = fmt(h.distance) + ' m';
    this.el.coins.textContent = fmt(h.coins);
    this.el.score.textContent = fmt(h.score);
    this.el.speed.textContent = Math.round(h.speed * 3.6);
    this.el.multValue.textContent = 'x' + h.mult;
    if (h.powerCoins !== this.lastPower) {
      this.lastPower = h.powerCoins;
      $('hud-power').textContent = h.powerCoins;
      $('hud-power-wrap').classList.toggle('hidden', !h.powerCoins);
    }
    this.el.multFill.style.transform = `scaleX(${Math.min(1, h.multProgress)})`;
    this.el.mult.dataset.level = h.mult;
    if (h.mult !== this.lastMult) {
      this.el.mult.classList.remove('bump'); void this.el.mult.offsetWidth; this.el.mult.classList.add('bump');
      this.lastMult = h.mult;
    }
    this.setVignette(h.near);
  }

  setVignette(v) { this.el.vignette.style.opacity = v; }

  popup(text, x, y, cls = '') {
    const d = document.createElement('div');
    d.className = 'popup ' + cls;
    d.textContent = text;
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    this.el.popups.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }

  banner(text, cls = '') {
    const b = this.el.banner;
    b.className = '';
    b.textContent = text;
    void b.offsetWidth;
    b.className = 'show ' + cls;
  }

  flash() {
    const f = this.el.flash;
    f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  }

  showGameOver(run, res, error) {
    $('go-newbest').classList.toggle('hidden', !res?.newHighscore);
    $('go-error').textContent = error || '';
    $('go-error').classList.toggle('hidden', !error);
    $('go-cause').textContent = run.cause || '';
    $('go-dist').textContent = fmt(run.distance) + ' m';
    $('go-score').textContent = fmt(run.score);
    $('go-coins').textContent = '+' + fmt(run.coins);
    $('go-mult').textContent = 'x' + run.maxMultiplier;
    const dbl = $('btn-double');
    dbl.classList.toggle('hidden', !res || run.coins <= 0);
    dbl.disabled = false;
    dbl.innerHTML = `▶ +${fmt(run.coins)} Münzen extra <small>Werbung</small>`;
    const p = res?.profile ?? this.profile;
    const coins = p?.coins ?? 0, power = p?.powerCoins ?? 0;
    $('btn-go-roulette').classList.toggle('hidden', coins < MIN_CHIP);
    $('btn-go-slots').classList.toggle('hidden', power < SLOT.cost);
    const goPower = $('go-power');
    goPower.classList.toggle('hidden', !run.powerCoins);
    goPower.innerHTML = run.powerCoins ? `<span class="power-icon">⚡</span>+${run.powerCoins} Powerup-${run.powerCoins === 1 ? 'Münze' : 'Münzen'}` : '';
    $('go-hint').textContent = run.powerCoins > 0 ? `🎰 ${power} ⚡ – dreh am Automaten für Powerups!`
      : coins >= MIN_CHIP ? '🎡 Setz deine Münzen am Roulette – ein Volltreffer kann Skins bringen!'
        : `🎡 Noch ${fmt(MIN_CHIP - coins)} Münzen bis zum ersten Chip!`;
    this.showScreen('gameover');
  }

  markDoubled() {
    const dbl = $('btn-double');
    dbl.disabled = true;
    dbl.textContent = 'Verdoppelt ✓';
    const c = $('go-coins');
    c.textContent = '+' + fmt(parseInt(c.textContent.replace(/\D/g, ''), 10) * 2);
  }

  doubleFailed(message) {
    const dbl = $('btn-double');
    dbl.disabled = true;
    dbl.textContent = message;
  }

  get blocked() { return this.modals.length > 0; }

  focusables(el) {
    return [...el.querySelectorAll(FOCUSABLE)]
      .filter((x) => x.tabIndex >= 0 && !x.matches(':disabled') && x.getClientRects().length > 0);
  }

  focusModal(el) {
    (this.focusables(el)[0] || el).focus({ preventScroll: true });
  }

  pushModal(element, { dismissable = false, onDismiss = null, focusDialog = false } = {}) {
    this.modals.push({ element, dismissable, onDismiss, restore: document.activeElement });
    element.style.zIndex = String(10 + this.modals.length);
    if (!element.hasAttribute('tabindex')) element.tabIndex = -1;
    element.classList.remove('hidden');
    if (focusDialog) element.focus({ preventScroll: true });
    else this.focusModal(element);
  }

  popModal() {
    const top = this.modals.pop();
    if (!top) return;
    top.element.classList.add('hidden');
    top.element.style.zIndex = '';
    if (top.restore instanceof HTMLElement) top.restore.focus({ preventScroll: true });
    const next = this.modals.at(-1);
    if (next && !next.element.contains(document.activeElement)) this.focusModal(next.element);
    else if (top.element.contains(document.activeElement)) document.activeElement.blur();
    if (!this.modals.length) this.idleWaiters.splice(0).forEach((resolve) => resolve());
  }

  closeModal(element) {
    if (this.modals.at(-1)?.element === element) return this.popModal();
    const i = this.modals.findIndex((m) => m.element === element);
    if (i < 0) return;
    this.modals.splice(i, 1);
    element.classList.add('hidden');
    element.style.zIndex = '';
  }

  modalsClosed() {
    if (!this.modals.length) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  isOpen(id) {
    return this.modals.some((m) => m.element === $(id));
  }

  showPrivacy() {
    if (this.isOpen('privacy')) return;
    $('privacy-text').scrollTop = 0;
    this.pushModal($('privacy'), { dismissable: true });
  }

  closePrivacy() {
    if (this.modals.at(-1)?.element === $('privacy')) this.popModal();
  }

  syncConsentSwitches() {
    const allowed = $('consent-stats').checked && $('consent-adult').checked;
    const personal = $('consent-personal');
    personal.disabled = !allowed;
    if (!allowed) personal.checked = false;
  }

  askConsent(current) {
    if (this.consentDone) return this.consentDone.promise;
    const c = current?.decided ? current : { stats: false, personal: false, adult: current?.adult ?? false };
    $('consent-stats').checked = !!c.stats;
    $('consent-adult').checked = !!c.adult;
    $('consent-personal').checked = !!c.personal;
    $('consent-error').textContent = '';
    this.syncConsentSwitches();
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    this.consentDone = { promise, resolve };
    this.pushModal($('consent'));
    return promise;
  }

  async saveConsent({ stats, personal }) {
    if (this.consentBusy || !this.consentDone) return;
    const adult = $('consent-adult').checked;
    const buttons = ['btn-consent-reject', 'btn-consent-save', 'btn-consent-all'].map($);
    this.consentBusy = true;
    buttons.forEach((b) => { b.disabled = true; });
    $('consent-error').textContent = '';
    try {
      const res = await api.setConsent({ stats, personal: personal && stats && adult, adult });
      this.closeModal($('consent'));
      const done = this.consentDone;
      this.consentDone = null;
      const granted = !this.profile?.consent?.stats && res.profile.consent.stats;
      this.game.applyProfile(res.profile);
      if (granted) this.game.startSession(true);
      if (this.current === 'account') this.renderAccount();
      done.resolve(res.profile.consent);
    } catch (e) {
      $('consent-error').textContent = e.message;
    } finally {
      this.consentBusy = false;
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  modalKey(e) {
    const top = this.modals.at(-1);
    if (!top) return;
    if (e.key === 'Escape') {
      if (!top.dismissable) return;
      e.preventDefault();
      this.popModal();
      top.onDismiss?.();
      return;
    }
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const items = this.focusables(top.element);
    if (!items.length) return top.element.focus({ preventScroll: true });
    const i = items.indexOf(document.activeElement);
    const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
    items[next].focus({ preventScroll: true });
  }

  showNotice(text) {
    const el = $('notice');
    $('notice-text').textContent = text;
    if (!this.modals.some((m) => m.element === el)) this.pushModal(el, { dismissable: true });
  }

  closeNotice() {
    if (this.modals.at(-1)?.element === $('notice')) this.popModal();
  }

  showNudge(d) {
    const el = $('nudge');
    if (this.nudgeDone) {
      api.engageOutcome(d.id, 'dropped');
      return Promise.resolve('dropped');
    }
    $('nudge-text').textContent = nudgeText(d.reason);
    return new Promise((resolve) => {
      const finish = (outcome) => {
        if (this.nudgeDone !== finish) return;
        this.nudgeDone = null;
        this.closeModal(el);
        api.engageOutcome(d.id, outcome);
        resolve(outcome);
      };
      this.nudgeDone = finish;
      this.pushModal(el, { dismissable: true, focusDialog: true, onDismiss: () => finish('dismissed') });
    });
  }

  fakeAd(seconds, kind = 'rewarded') {
    return new Promise((resolve) => {
      const text = AD_TEXT[kind] ?? AD_TEXT.rewarded;
      let n = seconds;
      $('ad-title').textContent = text.title;
      $('ad-note').textContent = text.note;
      $('ad-count').textContent = n;
      this.pushModal($('ad-overlay'));
      const iv = setInterval(() => {
        n--;
        $('ad-count').textContent = Math.max(n, 0);
        if (n <= 0) { clearInterval(iv); this.popModal(); resolve(true); }
      }, 1000);
    });
  }

  slotMessage(text) {
    const d = document.createElement('div');
    d.className = 'prize muted';
    d.textContent = text;
    $('slot-result').replaceChildren(d);
  }

  setSlotControls(enabled) {
    const broke = !this.profile || (this.profile.powerCoins ?? 0) < SLOT.cost;
    $('btn-spin').disabled = !enabled || broke || !this.slotMachine;
    $('btn-autospin').disabled = !this.slotMachine || (broke && !this.autoSpin);
  }

  setAutoSpin(on) {
    clearTimeout(this._autoT);
    this.autoSpin = on;
    const b = $('btn-autospin');
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? 'Stopp' : 'Auto';
    if (on && !this.spinning) this.spin();
    else this.setSlotControls(!this.spinning);
  }

  async openSlots() {
    this.showScreen('slots');
    if (!this.spinning) $('slot-result').replaceChildren();
    if (!this.slotMachine) {
      const { SlotMachine } = await import('../game/slotMachine.js');
      this.slotMachine = new SlotMachine($('slot-canvas'));
      this.slotMachine.onPull = () => this.spin();
    }
    this.setProfile(this.profile);
    if (this.current === 'slots') this.slotMachine.start();
  }

  async spin() {
    if (this.spinning || this.current !== 'slots' || !this.slotMachine) return;
    if (!this.profile || (this.profile.powerCoins ?? 0) < SLOT.cost) {
      this.slotMessage('Zu wenig Powerup-Münzen – flieg eine Runde!');
      if (this.autoSpin) this.setAutoSpin(false);
      return;
    }
    audio.ensure();
    this.spinning = true;
    this.syncBackHints();
    this.setSlotControls(false);
    $('slot-result').replaceChildren();
    const machine = this.slotMachine;
    machine.setMode('idle');
    machine.pull();
    audio.lever();
    const startPower = this.profile.powerCoins ?? 0;
    let res;
    try {
      res = await api.spin();
    } catch (e) {
      this.slotMessage(e.message);
      this.spinning = false;
      this.setAutoSpin(false);
      await this.refreshProfile();
      return;
    }
    this.game.applyProfile(res.profile);
    machine.setMode('spinning');
    $('slot-coins').textContent = fmt(startPower - SLOT.cost);
    const { reels } = res;
    const tense = isPowerSymbol(reels[0]) && isPowerSymbol(reels[1]);
    const durations = [0, 1, 2].map((i) => SPIN_MS.base + i * SPIN_MS.step + (i === 2 && tense ? SPIN_MS.tension : 0));
    const tease = tense && !isPowerSymbol(reels[2]) ? reels[0] : null;
    let ticker = setInterval(() => audio.tick(), 90);
    const done = machine.spinReels(reels, durations, tease);
    done.forEach((p, i) => p.then(() => audio.reelStop(i)));
    if (tense) {
      done[1].then(() => {
        if (!machine.running) return;
        machine.tense(2);
        audio.tension((durations[2] - durations[1]) / 1000);
        clearInterval(ticker);
        ticker = setInterval(() => audio.heartbeat(), 300);
      });
    }
    await Promise.all(done);
    clearInterval(ticker);
    machine.setMode('idle');
    this.showSlotResult(res);
    this.spinning = false;
    this.setProfile(this.profile);
    if (!this.autoSpin) return;
    if (this.current !== 'slots' || (this.profile.powerCoins ?? 0) < SLOT.cost) this.setAutoSpin(false);
    else this._autoT = setTimeout(() => this.spin(), res.count ? 1500 : 700);
  }

  flashBanner(text, cls = '', color = '') {
    const el = $('slot-flash');
    el.textContent = text;
    el.className = 'slot-flash ' + cls;
    el.style.setProperty('--rc', color);
    void el.offsetWidth;
    el.classList.add('show');
  }

  rain(count, color = null, box = $('coin-rain')) {
    if (reducedMotion()) return;
    for (let i = 0; i < count; i++) {
      const d = document.createElement('span');
      d.className = color ? 'drop confetti' : 'drop coin-icon';
      d.style.setProperty('--x', `${rand(0, 100)}%`);
      d.style.setProperty('--dx', `${rand(-80, 80)}px`);
      d.style.setProperty('--r', `${rand(-900, 900)}deg`);
      d.style.setProperty('--d', `${rand(1.3, 2.3)}s`);
      d.style.setProperty('--delay', `${rand(0, 0.6)}s`);
      if (color) d.style.setProperty('--c', Math.random() < 0.6 ? color : '#ffe27a');
      d.addEventListener('animationend', () => d.remove());
      box.append(d);
    }
  }

  countCoins(el, from, to, ms = 800) {
    if (from === to) {
      el.textContent = fmt(to);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const t0 = performance.now();
      let last = -1;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms);
        el.textContent = fmt(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
        const bucket = Math.floor(k * 14);
        if (bucket !== last && to > from) { last = bucket; audio.countTick(); }
        if (k < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  showSlotResult(res) {
    const box = $('slot-result');
    const machine = this.slotMachine;
    const { reels, won, count } = res;
    if (!count) {
      machine.setMode('lose');
      this.slotMessage(LOSE_LINES[Math.floor(Math.random() * LOSE_LINES.length)]);
      box.firstElementChild.classList.add('prize-lose');
      audio.lose();
      return;
    }
    const kinds = POWERUP_ORDER.filter((k) => won[k] > 0);
    machine.hit(reels.map(isPowerSymbol));
    machine.setMode(count === 3 ? 'jackpot' : 'win');
    const icons = kinds.map((k) => `${POWERUPS[k].icon}×${won[k]}`).join('  ');
    const pill = document.createElement('div');
    pill.className = 'prize';
    const strong = document.createElement('span');
    strong.className = 'prize-coins';
    strong.textContent = `+${count} ${count === 1 ? 'Powerup' : 'Powerups'}  ${icons}`;
    pill.append(strong);
    box.replaceChildren(pill);
    for (const k of kinds) {
      const chip = $('paytable').querySelector(`[data-kind="${k}"]`);
      chip?.classList.remove('bump'); void chip?.offsetWidth; chip?.classList.add('bump');
    }
    const color = POWERUPS[kinds[0]].color;
    this.flashBanner(count === 3 ? 'MAXIMUM!' : count === 2 ? 'DOPPELT!' : 'TREFFER!', count === 3 ? 'gold' : 'rare', color);
    if (count === 3) {
      machine.shake(0.06);
      this.rain(40, color);
      audio.jackpot();
      this.party('MAXIMUM!', $('machine'));
    } else if (count === 2) {
      this.rain(26, color);
      audio.bigWin();
      this.shakeCard('#slots');
    } else {
      this.rain(14, color);
      audio.win('rare');
    }
  }

  itemCard(it, duplicate, refund) {
    const rar = RARITIES[it.rarity];
    const card = document.createElement('div');
    card.className = 'prize prize-item';
    card.style.setProperty('--rc', rar.color);
    const figure = it.category === 'character';
    const url = figure && cachedPortrait(it, true);
    const look = !figure ? swatch(it, true)
      : `<span class="portrait big ${it.rarity}">${url ? `<img src="${url}" alt="">` : swatch(it, true)}</span>`;
    card.innerHTML = `${look}<div class="prize-text"><small></small><b></b><span class="muted"></span></div>`;
    if (figure && !url) {
      portrait(it, true).then((src) => {
        const img = document.createElement('img');
        img.src = src;
        img.alt = '';
        card.querySelector('.portrait')?.replaceChildren(img);
      }, () => {});
    }
    card.querySelector('small').textContent = `${rar.label} · ${CATEGORIES[it.category]}`;
    card.querySelector('b').textContent = it.name;
    card.querySelector('.muted').textContent = duplicate ? `Doppelt → +${fmt(refund)} Münzen` : 'NEU in deiner Garage!';
    if (!duplicate) {
      const btn = document.createElement('button');
      btn.className = 'btn btn-small';
      btn.type = 'button';
      btn.textContent = 'Anziehen';
      btn.onclick = async () => {
        btn.disabled = true;
        if (await this.equip(it.id)) btn.textContent = 'Aktiv ✓';
        else btn.disabled = false;
      };
      card.append(btn);
    }
    return card;
  }

  shakeCard(screen) {
    if (reducedMotion()) return;
    const card = document.querySelector(`${screen} .card`);
    card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
  }

  party(text, anchor, figure = null) {
    const party = $('party');
    $('party-text').textContent = text;
    const fig = $('party-figure');
    fig.replaceChildren();
    fig.classList.toggle('hidden', !figure);
    if (figure) {
      portrait(figure, true).then((src) => {
        const img = document.createElement('img');
        img.src = src;
        img.alt = '';
        fig.replaceChildren(img);
      }, () => fig.classList.add('hidden'));
    }
    party.classList.remove('hidden');
    audio.megaMusic(PARTY_MS / 1000);
    const screen = anchor.closest('.screen');
    const rainBox = screen.querySelector('.coin-rain');
    this.shakeCard(`#${screen.id}`);
    clearInterval(this._partyRain);
    clearTimeout(this._partyEnd);
    let bursts = 0;
    this._partyRain = setInterval(() => {
      this.rain(14, bursts % 2 ? '#ff4d6d' : null, rainBox);
      if (++bursts >= Math.floor(PARTY_MS / 700)) clearInterval(this._partyRain);
    }, 700);
    if (!reducedMotion()) this.flyDude(anchor);
    this._partyEnd = setTimeout(() => party.classList.add('hidden'), PARTY_MS);
  }

  flyDude(anchor) {
    const card = anchor.closest('.card');
    card.querySelectorAll('.dude').forEach((d) => d.remove());
    const dude = document.createElement('div');
    dude.className = 'dude';
    dude.title = 'Yeah!';
    dude.innerHTML = DUDE_SVG;
    dude.onclick = (e) => {
      e.stopPropagation();
      audio.partyHorn();
      this.rain(24, '#ffe27a', anchor.closest('.screen').querySelector('.coin-rain'));
      this.spark(card, dude.offsetLeft + 32, dude.offsetTop, '😎');
    };
    card.append(dude);
    const t0 = performance.now();
    let lastSpark = 0;
    const step = (now) => {
      const t = now - t0;
      if (t > PARTY_MS || !dude.isConnected) { dude.remove(); return; }
      const box = anchor.getBoundingClientRect(), cb = card.getBoundingClientRect();
      const cx = box.left - cb.left + box.width / 2, cy = box.top - cb.top + box.height / 2;
      const rx = box.width / 2 + 30, ry = box.height / 2 + 34;
      const a = (t / 2300) * Math.PI * 2;
      const x = Math.min(cb.width - 30, Math.max(30, cx + Math.cos(a) * rx + Math.sin(a * 3) * 8));
      const y = cy + Math.sin(a) * ry + Math.cos(a * 2) * 10;
      const ang = Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx) * 180 / Math.PI;
      const flip = Math.abs(ang) > 90 ? -1 : 1;
      dude.style.transform = `translate(${x - 32}px, ${y - 20}px) rotate(${ang}deg) scaleY(${flip})`;
      if (now - lastSpark > 90) {
        lastSpark = now;
        this.spark(card, x, y, Math.random() < 0.5 ? '✨' : '⭐');
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  spark(parent, x, y, text) {
    const s = document.createElement('span');
    s.className = 'spark';
    s.textContent = text;
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.addEventListener('animationend', () => s.remove());
    parent.append(s);
  }

  logoTap() {
    const now = performance.now();
    this.logoTaps = [...this.logoTaps.filter((t) => now - t < 2500), now];
    if (this.logoTaps.length < 7) return;
    this.logoTaps = [];
    const logo = $('logo');
    logo.classList.remove('spin'); void logo.offsetWidth; logo.classList.add('spin');
    audio.ensure();
    audio.jackpot();
    this.rain(40, null, $('menu-rain'));
    this.rain(30, '#c45cff', $('menu-rain'));
  }

  renderInventory() {
    const p = this.profile;
    const chips = POWERUP_ORDER.map((k) => {
      const c = document.createElement('span');
      c.className = 'pu-chip';
      c.dataset.kind = k;
      c.textContent = `${POWERUPS[k].icon} ${POWERUPS[k].label} ×${p?.powerups?.[k] ?? 0}`;
      return c;
    });
    const note = document.createElement('span');
    note.className = 'pay-note';
    note.textContent = 'Jedes Powerup-Symbol auf der Linie = 1 Powerup, max. 3 pro Dreh';
    $('paytable').replaceChildren(...chips, note);
  }

  tableSpot(el, bet, at = null) {
    el.type = 'button';
    el.dataset.key = betKey(bet, at);
    const tok = document.createElement('span');
    tok.className = 'r-tok hidden';
    el.append(tok);
    el.onclick = () => this.placeChip(bet, at);
    el.oncontextmenu = (e) => { e.preventDefault(); this.removeSpot(betKey(bet, at)); };
    return el;
  }

  buildTable() {
    const num = (n) => {
      const b = document.createElement('button');
      b.className = `r-num c-${pocketColor(n)}${n === 0 ? ' zero' : ''}`;
      b.textContent = n;
      b.setAttribute('aria-label', `Zahl ${n}`);
      return this.tableSpot(b, 'number', n);
    };
    $('r-numbers').replaceChildren(num(0), ...NUMBER_ROWS.flat().map(num));
    $('r-bets').replaceChildren(...BET_ORDER.map((bet) => {
      const b = document.createElement('button');
      b.className = `r-bet${bet === 'red' ? ' c-red' : bet === 'black' ? ' c-black' : ''}${bet.startsWith('dozen') ? ' wide' : ''}`;
      b.textContent = ROULETTE.bets[bet].label;
      const odds = document.createElement('small');
      odds.textContent = `×${String(ROULETTE.bets[bet].payout).replace('.', ',')}`;
      b.append(odds);
      return this.tableSpot(b, bet);
    }));
    $('r-chips').replaceChildren(...ROULETTE.chips.map((chip) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'r-chip';
      b.dataset.chip = chip;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', `Chip ${chip} Münzen`);
      b.style.setProperty('--chip', CHIP_COLORS[chip] ?? '#ff7a1a');
      b.textContent = chip;
      b.onclick = () => { this.rChip = chip; audio.tick(); this.syncTable(); };
      return b;
    }));
    $('btn-r-undo').onclick = () => this.undoChip();
    $('btn-r-clear').onclick = () => this.clearTable();
  }

  tableTotal() {
    let sum = 0;
    for (const b of this.rBets.values()) sum += b.stake;
    return sum;
  }

  placeChip(bet, at) {
    if (this.rouletteSpinning) return;
    const coins = this.profile?.coins ?? 0;
    const total = this.tableTotal();
    const k = betKey(bet, at);
    if (total + this.rChip + rouletteFee(total + this.rChip) > coins) return this.tableNote('Zu wenig Münzen für diesen Chip.');
    if (total + this.rChip > ROULETTE.maxTotal) return this.tableNote(`Höchsteinsatz ${fmt(ROULETTE.maxTotal)} Münzen pro Dreh.`);
    if (!this.rBets.has(k) && this.rBets.size >= ROULETTE.maxBets) return this.tableNote(`Höchstens ${ROULETTE.maxBets} Felder pro Dreh.`);
    const cur = this.rBets.get(k);
    this.rBets.set(k, { bet, pick: at, stake: (cur?.stake ?? 0) + this.rChip });
    this.rSteps.push({ k, amount: this.rChip });
    audio.tick();
    this.syncTable();
  }

  removeSpot(k) {
    if (this.rouletteSpinning || !this.rBets.has(k)) return;
    this.rBets.delete(k);
    this.rSteps = this.rSteps.filter((st) => st.k !== k);
    this.syncTable();
  }

  undoChip() {
    if (this.rouletteSpinning) return;
    const last = this.rSteps.pop();
    if (!last) return;
    const cur = this.rBets.get(last.k);
    if (cur) {
      cur.stake -= last.amount;
      if (cur.stake <= 0) this.rBets.delete(last.k);
    }
    this.syncTable();
  }

  clearTable() {
    if (this.rouletteSpinning) return;
    this.rBets.clear();
    this.rSteps = [];
    this.syncTable();
  }

  tableNote(text) {
    const info = $('r-info');
    info.textContent = text;
    info.classList.remove('warn'); void info.offsetWidth; info.classList.add('warn');
    clearTimeout(this._noteT);
    this._noteT = setTimeout(() => this.syncTable(), 1800);
  }

  syncTable() {
    const coins = this.profile?.coins ?? 0;
    const total = this.tableTotal();
    document.querySelectorAll('#roulette [data-key]').forEach((el) => {
      const b = this.rBets.get(el.dataset.key);
      const tok = el.querySelector('.r-tok');
      tok.classList.toggle('hidden', !b);
      tok.textContent = b ? (b.stake >= 1000 ? `${Math.round(b.stake / 100) / 10}k` : b.stake) : '';
      el.classList.toggle('has-chip', !!b);
    });
    document.querySelectorAll('#r-chips .r-chip').forEach((el) => {
      const chip = Number(el.dataset.chip);
      el.setAttribute('aria-checked', String(chip === this.rChip));
      el.disabled = this.rouletteSpinning || total + chip + rouletteFee(total + chip) > coins;
    });
    const info = $('r-info');
    info.classList.remove('warn');
    info.replaceChildren();
    const strong = (t) => { const b = document.createElement('b'); b.textContent = t; return b; };
    if (!total) {
      info.append('Chip wählen, dann auf Zahlen oder Felder tippen. ', strong(`Zahl: ×${ROULETTE.bets.number.payout} + Skin-Chance`),
        ` · je höher der Einsatz, desto höher die Chance · ab ${FIGURE_STAKE}: `, strong('👑 Figur möglich'));
    } else {
      const top = Math.max(0, ...[...this.rBets.values()].filter((b) => b.bet === 'number').map((b) => b.stake));
      const tier = itemTier(top);
      info.append('Einsatz ', strong(`${fmt(total)} Münzen`), ` + ${fmt(rouletteFee(total))} Tischgebühr auf ${this.rBets.size} ${this.rBets.size === 1 ? 'Feld' : 'Feldern'}`);
      if (tier) info.append(' · Volltreffer: ', strong(`${Math.round(itemChance(top) * 100)} % Chance auf ${tier.weights.mythic ? 'Skin oder 👑 Figur' : 'Skin'}`));
      if (total + rouletteFee(total) > coins) info.append(' · ', strong('mehr als dein Guthaben'));
    }
    $('btn-roulette-spin').disabled = this.rouletteSpinning || !total || total + rouletteFee(total) > coins;
    $('btn-r-undo').disabled = this.rouletteSpinning || !this.rSteps.length;
    $('btn-r-clear').disabled = this.rouletteSpinning || !this.rBets.size;
  }

  renderHistory() {
    $('roulette-history').replaceChildren(...this.rHistory.map((n) => {
      const d = document.createElement('span');
      d.className = `r-dot c-${pocketColor(n)}`;
      d.textContent = n;
      return d;
    }));
  }

  async openRoulette() {
    this.showScreen('roulette');
    if (!this.rouletteSpinning) $('roulette-result').replaceChildren();
    this.setProfile(this.profile);
    if (!this.wheel) {
      const { RouletteWheel } = await import('../game/rouletteWheel.js');
      this.wheel = new RouletteWheel($('roulette-canvas'));
      let last = 0;
      this.wheel.onTick = () => {
        const now = performance.now();
        if (now - last > 55) { last = now; audio.wheelTick(); }
      };
    }
    if (this.current === 'roulette') this.wheel.start();
  }

  rouletteMessage(html, cls = '') {
    $('roulette-result').innerHTML = `<div class="prize ${cls}">${html}</div>`;
  }

  async spinRoulette() {
    if (this.rouletteSpinning || this.current !== 'roulette' || !this.wheel) return;
    const total = this.tableTotal();
    if (!total) return this.tableNote('Leg zuerst einen Chip auf den Tisch.');
    if (!this.profile || this.profile.coins < total) {
      this.rouletteMessage('Zu wenig Münzen – flieg eine Runde!', 'muted');
      return;
    }
    audio.ensure();
    this.rouletteSpinning = true;
    this.syncBackHints();
    this.syncTable();
    $('roulette-result').replaceChildren();
    $('roulette-number').classList.add('hidden');
    document.querySelectorAll('#roulette .won, #roulette .hit').forEach((el) => el.classList.remove('won', 'hit'));
    const startCoins = this.profile.coins;
    let res;
    try {
      res = await api.roulette({ bets: [...this.rBets.values()] });
      if (res.item?.category === 'character') portrait(res.item, true).catch(() => {});
    } catch (e) {
      this.rouletteMessage(e.message, 'muted');
      this.rouletteSpinning = false;
      await this.refreshProfile();
      return;
    }
    $('roulette-coins').textContent = fmt(startCoins - total - (res.fee ?? 0));
    audio.lever();
    await this.wheel.spin(res.number, reducedMotion());
    this.rouletteSpinning = false;
    const badge = $('roulette-number');
    badge.className = `r-number c-${res.color}`;
    badge.textContent = res.number;
    this.rHistory = [res.number, ...this.rHistory].slice(0, 8);
    this.renderHistory();
    document.querySelector(`#r-numbers [data-key="${betKey('number', res.number)}"]`)?.classList.add('hit');
    for (const b of res.bets) if (b.win) document.querySelector(`#roulette [data-key="${betKey(b.bet, b.pick)}"]`)?.classList.add('won');
    this.game.applyProfile(res.profile);
    this.countCoins($('roulette-coins'), startCoins - total - (res.fee ?? 0), res.profile.coins);
    this.showRouletteResult(res, total);
    if (res.item && !res.duplicate && await this.game.slotNudge()) this.openAccount('signup');
  }

  showRouletteResult(res, total) {
    const where = `${res.number} ${COLOR_NAMES[res.color]}`;
    const box = $('roulette-result');
    if (!res.payout && !res.item) {
      this.rouletteMessage(`${where} – ${LOSE_LINES[Math.floor(Math.random() * LOSE_LINES.length)]}`, 'prize-lose');
      this.shakeCard('#roulette');
      audio.lose();
      return;
    }
    const pill = document.createElement('div');
    pill.className = 'prize';
    const strong = document.createElement('span');
    strong.className = 'prize-coins';
    strong.textContent = res.payout ? `${where} – +${fmt(res.payout)} Münzen` : `${where} – GEWONNEN!`;
    pill.append(strong);
    box.replaceChildren(pill);
    if (res.item) box.append(this.itemCard(res.item, res.duplicate, res.refund));
    const rainBox = $('roulette-rain');
    const rar = res.item ? res.item.rarity : null;
    if (rar === 'mythic' || rar === 'legendary') {
      audio.jackpot();
      this.party(rar === 'mythic' ? 'MYTHISCH!' : 'LEGENDÄR!', $('roulette-stage'), res.item.category === 'character' ? res.item : null);
    } else if (res.item || res.payout >= total * 10) {
      audio.jackpot();
      this.party('VOLLTREFFER!', $('roulette-stage'));
    } else if (res.payout > total) {
      audio.bigWin();
      this.rain(30, '#ffe27a', rainBox);
      this.rain(16, null, rainBox);
      this.shakeCard('#roulette');
    } else {
      audio.win('rare');
      this.rain(14, null, rainBox);
    }
  }

  openGarage() {
    this.showScreen('garage');
    this.renderGarage();
    this.warmPortraits();
  }

  async refreshProfile() {
    try {
      this.game.applyProfile(await api.getMe());
    } catch (e) {
      this.setProfile(this.profile);
    }
  }

  async equip(id) {
    try {
      const res = await api.equip(id);
      this.game.applyProfile(res.profile);
      return true;
    } catch (e) {
      await this.refreshProfile();
      return false;
    } finally {
      if (this.current === 'garage') this.renderGarage();
    }
  }

  renderGarage() {
    const p = this.profile;
    const inv = new Set(p.inventory);
    const eq = p.equipped[this.garageCat];
    const items = itemsByCategory(this.garageCat)
      .sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity));
    const owned = items.filter((i) => inv.has(i.id)).length;
    $('garage-progress').textContent = `${owned} / ${items.length} gesammelt`;
    $('garage-progress-fill').style.transform = `scaleX(${owned / items.length})`;
    const grid = $('garage-grid');
    grid.innerHTML = items.map((it) => {
      const has = inv.has(it.id), rar = RARITIES[it.rarity];
      const fallback = has ? swatch(it) : '<span class="swatch locked-swatch">?</span>';
      const url = it.category === 'character' && cachedPortrait(it, has);
      const look = it.category !== 'character' ? fallback
        : `<span class="portrait ${has ? it.rarity : 'locked'}" data-portrait="${it.id}" data-owned="${has ? 1 : 0}">${url ? `<img src="${url}" alt="">` : fallback}</span>`;
      return `<button class="item ${has ? '' : 'locked'} ${eq === it.id ? 'equipped' : ''}" data-id="${it.id}" style="--rc:${rar.color}" ${has ? '' : 'disabled'}>
        ${look}
        <b>${has ? it.name : '???'}</b>
        <small>${rar.label}</small>
        ${eq === it.id ? '<span class="tag">Aktiv</span>' : ''}
      </button>`;
    }).join('');
    grid.querySelectorAll('.item:not(.locked)').forEach((b) => { b.onclick = () => this.equip(b.dataset.id); });
    for (const it of items) {
      const has = inv.has(it.id);
      if (it.category !== 'character' || cachedPortrait(it, has)) continue;
      portrait(it, has).then((url) => {
        const slot = grid.querySelector(`[data-portrait="${it.id}"][data-owned="${has ? 1 : 0}"]`);
        if (!slot || slot.querySelector('img')) return;
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        slot.replaceChildren(img);
      }, () => {});
    }
  }

  warmPortraits() {
    const inv = new Set(this.profile?.inventory ?? []);
    for (const it of itemsByCategory('character')) portrait(it, inv.has(it.id)).catch(() => {});
  }

  openAccount(mode) {
    if (mode) this.accountMode = mode;
    this.showScreen('account');
    this.renderAccount();
  }

  hasGuestProgress() {
    const p = this.profile;
    if (!p || p.username) return false;
    return p.totalRuns > 0 || p.coins !== START_COINS || p.inventory.length > DEFAULT_ITEM_COUNT;
  }

  renderAccount() {
    const name = this.profile?.username;
    $('account-guest').classList.toggle('hidden', !!name);
    $('account-user').classList.toggle('hidden', !name);
    $('account-name').textContent = name || '';
    this.renderConsentState();
    this.closeDelete();
    this.setAccountMode(this.accountMode);
  }

  renderConsentState() {
    const c = this.profile?.consent;
    const onOff = (v) => (v ? 'an' : 'aus');
    $('account-consent-state').textContent = c?.decided
      ? `Statistik: ${onOff(c.stats)} · Personalisierte Angebote: ${onOff(c.personal)}`
      : 'Noch keine Auswahl getroffen.';
  }

  openDelete() {
    const registered = !!this.profile?.username;
    $('delete-text').textContent = registered
      ? 'Dein Konto, dein Spielstand, deine Münzen und Items werden endgültig gelöscht. Gib zur Bestätigung dein Passwort ein.'
      : 'Dein Gast-Spielstand mit Münzen und Items wird endgültig gelöscht. Danach startest du neu.';
    $('delete-password-label').classList.toggle('hidden', !registered);
    $('delete-password').value = '';
    $('delete-error').textContent = '';
    $('btn-delete-open').classList.add('hidden');
    $('delete-form').classList.remove('hidden');
    (registered ? $('delete-password') : $('btn-delete-cancel')).focus({ preventScroll: true });
  }

  closeDelete() {
    $('delete-form').classList.add('hidden');
    $('btn-delete-open').classList.remove('hidden');
    $('delete-password').value = '';
    $('delete-error').textContent = '';
  }

  async deleteAccount() {
    if (this.deleteBusy) return;
    const registered = !!this.profile?.username;
    const password = $('delete-password').value;
    if (registered && !password) {
      $('delete-error').textContent = 'Passwort falsch';
      return;
    }
    this.deleteBusy = true;
    $('btn-delete-confirm').disabled = true;
    try {
      const res = await api.deleteAccount(registered ? password : undefined);
      this.game.applyProfile(res.profile);
      $('account-username').value = '';
      this.accountMode = 'signup';
      this.renderAccount();
      this.showNotice('Dein Konto und deine Daten wurden gelöscht. Du spielst jetzt mit einem neuen Gast-Spielstand.');
      this.game.ensureConsent();
    } catch (e) {
      if (e.status === 401) await this.sessionLost(e.message);
      else $('delete-error').textContent = e.message;
    } finally {
      this.deleteBusy = false;
      $('btn-delete-confirm').disabled = false;
    }
  }

  async sessionLost(message) {
    const name = this.profile?.username || '';
    try {
      this.game.applyProfile(await api.getMe());
    } catch (e) {
      $('delete-error').textContent = e.message;
      return;
    }
    $('account-username').value = name;
    $('account-password').value = '';
    this.accountMode = 'login';
    this.renderAccount();
    $('account-error').textContent = message;
    this.game.ensureConsent();
  }

  setAccountMode(mode) {
    this.accountMode = mode;
    const login = mode === 'login';
    document.querySelectorAll('#account .tab').forEach((t) => t.classList.toggle('active', t.dataset.mode === mode));
    $('account-password').setAttribute('autocomplete', login ? 'current-password' : 'new-password');
    $('account-submit').textContent = login ? 'Anmelden' : 'Registrieren';
    $('account-warning').classList.toggle('hidden', !login || !this.hasGuestProgress());
    $('account-error').textContent = '';
  }

  async submitAccount() {
    if (this.accountBusy) return;
    const username = $('account-username').value.trim();
    const password = $('account-password').value;
    const login = this.accountMode === 'login';
    const error = $('account-error');
    if (!login && !ACCOUNT.usernamePattern.test(username)) {
      error.textContent = 'Benutzername: 3–20 Zeichen (A–Z, 0–9, _ . -)';
      return;
    }
    if (!login && (password.length < ACCOUNT.passwordMin || password.length > ACCOUNT.passwordMax)) {
      error.textContent = 'Passwort: 8–128 Zeichen';
      return;
    }
    this.accountBusy = true;
    $('account-submit').disabled = true;
    error.textContent = '';
    try {
      const res = login ? await api.login(username, password) : await api.signup(username, password);
      $('account-password').value = '';
      this.game.applyProfile(res.profile);
      this.renderAccount();
      if (login) this.game.ensureConsent();
    } catch (e) {
      error.textContent = e.message;
    } finally {
      this.accountBusy = false;
      $('account-submit').disabled = false;
    }
  }

  async logout() {
    const btn = $('btn-logout');
    btn.disabled = true;
    try {
      const res = await api.logout();
      this.game.applyProfile(res.profile);
      $('account-username').value = '';
      this.accountMode = 'login';
      this.renderAccount();
      this.game.ensureConsent();
    } catch (e) {
      this.setConnection('error', e.message);
      this.showScreen('menu');
    } finally {
      btn.disabled = false;
    }
  }
}

export { getItem };
