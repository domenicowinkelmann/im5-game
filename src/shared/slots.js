import { SLOT, RARITIES, ROULETTE, POWERUPS, POWERUP_ORDER, noPowerups } from './economy.js';
import { dropPool } from './items.js';

const pick = (rng, list) => list[rng(list.length)];

function weighted(rng, table) {
  let x = rng(table.reduce((sum, [, w]) => sum + w, 0));
  for (const [key, weight] of table) {
    x -= weight;
    if (x < 0) return key;
  }
  return table[table.length - 1][0];
}

export const isPowerSymbol = (s) => POWERUP_ORDER.some((k) => POWERUPS[k].icon === s);

export function rollSlot(rng) {
  const count = weighted(rng, SLOT.wins);
  const free = [0, 1, 2];
  const reels = [null, null, null];
  const won = noPowerups();
  for (let i = 0; i < count; i++) {
    const at = free.splice(rng(free.length), 1)[0];
    const kind = pick(rng, POWERUP_ORDER);
    won[kind]++;
    reels[at] = POWERUPS[kind].icon;
  }
  const fillers = [...SLOT.fillers];
  for (let i = 0; i < 3; i++) if (!reels[i]) reels[i] = fillers.splice(rng(fillers.length), 1)[0];
  return { reels, won, count };
}

const RED = new Set(ROULETTE.red);
export const MIN_CHIP = Math.min(...ROULETTE.chips);

export const pocketColor = (n) => (n === 0 ? 'green' : RED.has(n) ? 'red' : 'black');

export function cleanWager(input) {
  const list = input !== null && typeof input === 'object' && Array.isArray(input.bets) ? input.bets : null;
  if (!list || !list.length || list.length > ROULETTE.maxBets) return null;
  const merged = new Map();
  for (const b of list) {
    if (b === null || typeof b !== 'object' || Array.isArray(b)) return null;
    if (typeof b.bet !== 'string' || !Object.hasOwn(ROULETTE.bets, b.bet)) return null;
    if (!Number.isInteger(b.stake) || b.stake < MIN_CHIP || b.stake > ROULETTE.maxTotal) return null;
    let at = null;
    if (b.bet === 'number') {
      if (!Number.isInteger(b.pick) || b.pick < 0 || b.pick > 36) return null;
      at = b.pick;
    }
    const k = `${b.bet}:${at}`;
    merged.set(k, { bet: b.bet, pick: at, stake: (merged.get(k)?.stake ?? 0) + b.stake });
  }
  const bets = [...merged.values()];
  const total = bets.reduce((sum, b) => sum + b.stake, 0);
  if (total > ROULETTE.maxTotal) return null;
  return { bets, total };
}

export function betWins({ bet, pick: at }, n) {
  if (bet === 'number') return n === at;
  if (n === 0) return false;
  switch (bet) {
    case 'red': return RED.has(n);
    case 'black': return !RED.has(n);
    case 'even': return n % 2 === 0;
    case 'odd': return n % 2 === 1;
    case 'low': return n <= 18;
    case 'high': return n >= 19;
    case 'dozen1': return n <= 12;
    case 'dozen2': return n >= 13 && n <= 24;
    case 'dozen3': return n >= 25;
    default: return false;
  }
}

export const betPayout = (bet, stake) => Math.floor(stake * ROULETTE.bets[bet].payout);

export const itemTier = (stake) => ROULETTE.itemTiers.find((t) => stake >= t.min) ?? null;

export const itemChance = (stake) => Math.min(1, stake / ROULETTE.itemStake);

export const rouletteFee = (total) => Math.ceil(total * ROULETTE.fee);

export function rollRoulette(rng, wager) {
  const number = rng(37);
  const bets = wager.bets.map((b) => {
    const win = betWins(b, number);
    return { ...b, win, payout: win ? betPayout(b.bet, b.stake) : 0 };
  });
  const payout = bets.reduce((sum, b) => sum + b.payout, 0);
  const hit = bets.find((b) => b.bet === 'number' && b.win);
  const tier = hit ? itemTier(hit.stake) : null;
  const lucky = !!tier && rng(1000) < Math.round(itemChance(hit.stake) * 1000);
  const rarity = lucky ? weighted(rng, Object.entries(tier.weights)) : null;
  return { number, color: pocketColor(number), bets, payout, rarity };
}

export function rouletteItem(rng, rarity, owned) {
  if (!rarity) return { item: null, duplicate: false, refund: 0 };
  const pool = dropPool(rarity);
  const fresh = pool.filter((i) => !owned.includes(i.id));
  const item = pick(rng, rarity === 'mythic' && fresh.length ? fresh : pool);
  const duplicate = owned.includes(item.id);
  return { item, duplicate, refund: duplicate ? RARITIES[rarity].refund : 0 };
}
