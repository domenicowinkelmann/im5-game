import {
  COIN_TYPES, MULTIPLIER, TUNNEL_BONUS, STYLE_PER_SECOND, RUN_LIMITS, CHUNK_LENGTH, POWERUPS, POWERUP_ORDER,
} from './economy.js';

const COIN_KEYS = Object.keys(COIN_TYPES);
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function coinAllowance(duration) {
  const dur = Math.max(1, duration);
  return dur * RUN_LIMITS.maxCoinsPerSecond + RUN_LIMITS.coinBuffer * Math.min(1, dur / RUN_LIMITS.bufferSeconds);
}

export function maxMultiplierFor(duration) {
  const steps = Math.floor((duration + RUN_LIMITS.timeTolerance) / MULTIPLIER.stepSeconds);
  return Math.min(MULTIPLIER.max, 1 + steps);
}

export const maxTunnelsFor = (distance) => Math.floor(distance / CHUNK_LENGTH);

export const maxPowerCoinsFor = (distance) => Math.floor(distance / CHUNK_LENGTH) + 1;

export const maxPowerupUses = (kind, duration) =>
  Math.floor((Math.max(0, duration) + RUN_LIMITS.timeTolerance) / POWERUPS[kind].seconds) + 1;

export const powerupAllowance = (used) =>
  POWERUP_ORDER.reduce((sum, k) => sum + (used[k] ?? 0) * POWERUPS[k].coinAllowance, 0);

export const fitsElapsed = (duration, elapsedSeconds) => duration + RUN_LIMITS.minGapSeconds <= elapsedSeconds;

export function validateRun(body) {
  if (!isPlainObject(body)) return null;
  const { distance, score, coins, duration, maxMultiplier, tunnels, cause = '', coinsByType, powerCoins = 0, powerups = {} } = body;

  if (![distance, score, coins, tunnels].every(isCount)) return null;
  if (typeof duration !== 'number' || !Number.isFinite(duration)) return null;
  if (duration < 0 || duration > RUN_LIMITS.maxDuration) return null;
  if (!Number.isInteger(maxMultiplier) || maxMultiplier < 1 || maxMultiplier > maxMultiplierFor(duration)) return null;
  if (typeof cause !== 'string' || cause.length > 40) return null;
  if (!isPlainObject(coinsByType) || Object.keys(coinsByType).length !== COIN_KEYS.length) return null;
  if (!COIN_KEYS.every((k) => isCount(coinsByType[k]))) return null;
  if (!isCount(powerCoins) || powerCoins > maxPowerCoinsFor(distance)) return null;
  if (!isPlainObject(powerups) || Object.keys(powerups).some((k) => !POWERUP_ORDER.includes(k))) return null;
  const used = Object.fromEntries(POWERUP_ORDER.map((k) => [k, powerups[k] ?? 0]));
  if (!POWERUP_ORDER.every((k) => isCount(used[k]) && used[k] <= maxPowerupUses(k, duration))) return null;

  const base = COIN_KEYS.reduce((sum, k) => sum + coinsByType[k] * COIN_TYPES[k].value, 0);
  if (coins < base || coins > base * maxMultiplier) return null;
  if (coins > coinAllowance(duration) + powerupAllowance(used)) return null;
  if (distance > Math.max(1, duration) * RUN_LIMITS.maxSpeed + RUN_LIMITS.distanceBuffer) return null;
  if (tunnels > maxTunnelsFor(distance)) return null;

  const fixed = distance + tunnels * TUNNEL_BONUS;
  if (score < fixed || score > fixed + 1 + duration * STYLE_PER_SECOND * maxMultiplier) return null;

  return {
    distance, score, coins, duration, maxMultiplier, tunnels, cause,
    coinsByType: Object.fromEntries(COIN_KEYS.map((k) => [k, coinsByType[k]])),
    powerCoins,
    powerups: used,
  };
}
