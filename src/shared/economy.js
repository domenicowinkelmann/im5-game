export const COIN_TYPES = {
  bronze:  { value: 1,  color: '#c98a4b', label: 'Bronze' },
  silver:  { value: 5,  color: '#dfe6ee', label: 'Silber' },
  gold:    { value: 10, color: '#ffc83d', label: 'Gold' },
  diamond: { value: 50, color: '#7ff6ff', label: 'Diamant' },
};

export const MULTIPLIER = {
  nearDistance: 9,
  stepSeconds: 1.4,
  max: 5,
  resetDistance: 24,
  resetSeconds: 1.0,
};

export const TUNNEL_BONUS = 250;
export const STYLE_PER_SECOND = 15;

export const START_COINS = 150;

export const POWERUP_ORDER = ['jetpack', 'shield', 'magnet'];
export const POWERUPS = {
  jetpack: {
    label: 'Jetpack', icon: '🚀', key: 'Digit1', color: '#ff7a1a', seconds: 6,
    altitude: 30, speed: 72, coinSpacing: 6, coinLead: 80, coinStart: 55, coinAllowance: 14000,
    lanes: 4, laneGap: 8, laneSwitch: 0.22, blend: 0.55, maxBase: 30,
  },
  shield: { label: 'Rammschild', icon: '🛡️', key: 'Digit2', color: '#3fa7ff', seconds: 8, coinAllowance: 600 },
  magnet: { label: 'Magnet', icon: '🧲', key: 'Digit3', color: '#ff4d6d', seconds: 10, radius: 18, coinAllowance: 2500 },
};
export const POWERUP_RULES = { graceSeconds: 1.5 };
export const noPowerups = () => Object.fromEntries(POWERUP_ORDER.map((k) => [k, 0]));

export const POWER_COIN = { minChunk: 2, chance: 0.5625, minAlt: 9, maxAlt: 16, spread: 12, label: 'Powerup-Münze', icon: '⚡' };

export const ROULETTE = {
  chips: [10, 25, 50, 100, 250, 500],
  maxBets: 40,
  maxTotal: 5000,
  bets: {
    red: { label: 'Rot', payout: 1.5 },
    black: { label: 'Schwarz', payout: 1.5 },
    even: { label: 'Gerade', payout: 1.5 },
    odd: { label: 'Ungerade', payout: 1.5 },
    low: { label: '1–18', payout: 1.5 },
    high: { label: '19–36', payout: 1.5 },
    dozen1: { label: '1–12', payout: 2.5 },
    dozen2: { label: '13–24', payout: 2.5 },
    dozen3: { label: '25–36', payout: 2.5 },
    number: { label: 'Zahl', payout: 30 },
  },
  itemStake: 250,
  fee: 0.02,
  itemTiers: [
    { min: 500, weights: { legendary: 60, mythic: 40 } },
    { min: 150, weights: { epic: 50, legendary: 40, mythic: 10 } },
    { min: 50, weights: { rare: 60, epic: 35, legendary: 5 } },
    { min: 10, weights: { common: 75, rare: 25 } },
  ],
  wheel: [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26],
  red: [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36],
};

export const DIFFICULTY = { rampChunks: 22, max: 2.5, pace: 0.16 };

export const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic'];
export const RARITIES = {
  common:    { label: 'Gewöhnlich', color: '#9aa7b8', weight: 110, refund: 15,  symbol: '🪂' },
  rare:      { label: 'Selten',     color: '#3fa7ff', weight: 25, refund: 40,  symbol: '🔥' },
  epic:      { label: 'Episch',     color: '#b46cff', weight: 7,  refund: 100, symbol: '⭐' },
  legendary: { label: 'Legendär',   color: '#ffb020', weight: 3,  refund: 300, symbol: '💎' },
  mythic:    { label: 'Mythisch',   color: '#e03cff', weight: 1,  refund: 500, symbol: '👑' },
};
export const SLOT = {
  cost: 1,
  wins: [[0, 68], [1, 26], [2, 5], [3, 1]],
  fillers: ['🍀', '🪂', '🦅', '⭐', '🔥'],
};
export const SLOT_SYMBOLS = [...POWERUP_ORDER.map((k) => POWERUPS[k].icon), ...SLOT.fillers];

export const CHUNK_LENGTH = 160;

export const RUN_LIMITS = {
  maxCoinsPerSecond: 80,
  coinBuffer: 500,
  bufferSeconds: 20,
  maxSpeed: 125,
  distanceBuffer: 50,
  maxDuration: 1800,
  minGapSeconds: 0.5,
  timeTolerance: 0.05,
};

export const DOUBLE = { minDelaySeconds: 3, windowSeconds: 900, maxPerDay: 20 };

export const PLAYTIME = { spinSeconds: 3, slotGapSeconds: 60 };

export const ACCOUNT = { usernamePattern: /^[A-Za-z0-9_.-]{3,20}$/, passwordMin: 8, passwordMax: 128, guestRetentionHours: 24 };

export const SESSION = { timeoutMinutes: 30, touchSeconds: 60 };

export const PRIVACY = {
  version: 1,
  personalMinAge: 16,
  minGroupSize: 5,
  retention: { eventsDays: 90, sessionsDays: 90, decisionsDays: 90, profileMonths: 12 },
};

export const ADS = {
  interstitial: {
    seconds: 5,
    graceSessions: 2,
    graceRuns: 5,
    earlySessions: 4,
    everyRunsEarly: 6,
    everyRuns: 4,
    minGapSeconds: 180,
    maxPerSession: 3,
    maxPerDay: 8,
    rewardedRestSeconds: 300,
    minRunSeconds: 8,
    night: { from: 0, to: 5 },
    nightMaxPerSession: 1,
    offDaypartMaxPerSession: 1,
    continueSeconds: 120,
  },
  personal: { tolerantEveryRuns: 3, tiredEveryRuns: 6 },
};

export const NUDGE = {
  maxPerSession: 1,
  maxPerDay: 2,
  minGapMinutes: 120,
  pauseAfterDismissals: 3,
  dismissWindowHours: 72,
  highscoreMinRuns: 2,
  returnMinSession: 2,
  returnWithinSeconds: 120,
  progressSeconds: 600,
  progressSessionShare: 0.5,
  progressMinSeconds: 180,
  progressMinSessions: 2,
};

export const ADMIN = {
  pageSize: 50,
  maxPage: 100000,
  recentRows: 50,
  maxQuery: 40,
  days: { overview: 30, activity: 90, engagement: 30, audience: 90, max: 365 },
  weeks: { retention: 12, max: 52 },
  retentionDays: [1, 7, 30],
  sessionBinsSeconds: [60, 180, 300, 600, 1200, 1800, 3600],
  scoreBins: 10,
};

export const PLACEMENTS = ['gameover', 'menu', 'slot_item'];
export const OUTCOMES = { clicked: 'nudge', dismissed: 'nudge', continued: 'interstitial', dropped: null };
export const STATS_OUTCOMES = ['clicked', 'continued'];

export const DAYPARTS = {
  morgens: { from: 5, to: 11 },
  mittags: { from: 11, to: 14 },
  nachmittags: { from: 14, to: 18 },
  abends: { from: 18, to: 22 },
  nachts: { from: 22, to: 5 },
};

export const SEGMENTS = {
  windowDays: 90,
  recentDays: 30,
  usualGapMinHours: 6,
  favHourSpan: 3,
  trendRuns: 10,
  engagement: { recency: 0.4, active: 0.35, play: 0.25, recencyHours: 168, activeDays: 15, playMinutes: 300 },
  churn: { minSessions: 2, gapFactor: 2 },
  adTolerance: { continued: 4, shown: 5 },
  neu: { maxSessions: 3, maxAgeHours: 48 },
  stamm: { activeDays30: 8, sessions: 6 },
  rueckkehrer: { pauseHours: 48, usualFactor: 3, sessions: 4 },
  abwanderung: { churn: 0.6, sessions: 3 },
  daypart: { share: 0.4, minMinutes: 30 },
  wochenende: { share: 0.6, activeDays: 4 },
  werbeMuede: { shown: 4, below: 0.55 },
  werbeTolerant: { shown: 6, atLeast: 0.9 },
  guestProgress: { runs: 3, extraItems: 1, coins: 500 },
  devices: { mobile: 'mobil', tablet: 'tablet', desktop: 'desktop' },
};

export const EVENTS = {
  run_start: [],
  run_end: ['accepted', 'duration', 'distance', 'cause'],
  rewarded_ad_start: ['placement'],
  rewarded_ad_complete: ['placement'],
  screen_view: ['screen'],
  powerup_use: ['kind'],
};

export const EVENT_LIMITS = { maxBytes: 2000, maxString: 40 };

export function cleanEvent(name, data) {
  if (typeof name !== 'string' || !Object.hasOwn(EVENTS, name)) return null;
  if (data != null && (typeof data !== 'object' || Array.isArray(data))) return null;
  const clean = {};
  for (const key of EVENTS[name]) {
    const v = data?.[key];
    if (typeof v === 'boolean') clean[key] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) clean[key] = v;
    else if (typeof v === 'string') clean[key] = v.slice(0, EVENT_LIMITS.maxString);
  }
  return { name, data: Object.keys(clean).length ? clean : null };
}

export const CONTEXT = {
  screens: [['xs', 480], ['s', 768], ['m', 1200]],
  largeScreen: 'l',
  tzOffsetMax: 840,
  textMax: 40,
  hostMax: 100,
  timeZoneMax: 64,
  localeMax: 35,
};

export function screenClass(width) {
  const w = Number(width);
  if (!Number.isFinite(w) || w <= 0) return null;
  for (const [name, below] of CONTEXT.screens) if (w < below) return name;
  return CONTEXT.largeScreen;
}

const SCREEN_NAMES = [...CONTEXT.screens.map(([name]) => name), CONTEXT.largeScreen];
const TIME_ZONE = /^[A-Za-z][A-Za-z0-9_+\-/]*$/;
const LOCALE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

function contextText(v, max) {
  if (typeof v !== 'string') return null;
  const s = Array.from(v.replace(/\p{C}/gu, '').trim()).slice(0, max).join('').trim();
  return s || null;
}

function matching(v, pattern, max) {
  return typeof v === 'string' && v.length <= max && pattern.test(v) ? v : null;
}

export function cleanContext(input) {
  const c = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const utm = c.utm && typeof c.utm === 'object' && !Array.isArray(c.utm) ? c.utm : {};
  const host = typeof c.referrer === 'string' ? c.referrer.trim().toLowerCase() : null;
  return {
    tzOffset: Number.isInteger(c.tzOffset) && Math.abs(c.tzOffset) <= CONTEXT.tzOffsetMax ? c.tzOffset : null,
    timeZone: matching(c.timeZone, TIME_ZONE, CONTEXT.timeZoneMax),
    locale: matching(c.locale, LOCALE, CONTEXT.localeMax),
    screen: SCREEN_NAMES.includes(c.screen) ? c.screen : null,
    touch: typeof c.touch === 'boolean' ? c.touch : null,
    referrer: matching(host, HOST, CONTEXT.hostMax),
    utm: {
      source: contextText(utm.source, CONTEXT.textMax),
      medium: contextText(utm.medium, CONTEXT.textMax),
      campaign: contextText(utm.campaign, CONTEXT.textMax),
    },
  };
}
