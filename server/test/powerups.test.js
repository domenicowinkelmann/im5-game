import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';
import { validateRun, maxPowerCoinsFor, maxPowerupUses, powerupAllowance, coinAllowance } from '../../src/shared/runs.js';
import {
  rollRoulette, cleanWager, betWins, betPayout, pocketColor, itemTier, itemChance, rouletteItem, rouletteFee, MIN_CHIP,
} from '../../src/shared/slots.js';
import { ITEMS, getItem } from '../../src/shared/items.js';
import {
  POWERUPS, POWERUP_ORDER, ROULETTE, RARITIES, COIN_TYPES, MULTIPLIER, CHUNK_LENGTH, PLAYTIME, noPowerups,
} from '../../src/shared/economy.js';

const RUN = {
  distance: 1200, score: 1900, coins: 30, duration: 40, maxMultiplier: 2, tunnels: 1,
  cause: 'Baum erwischt', coinsByType: { bronze: 10, silver: 2, gold: 0, diamond: 0 },
};

const sequence = (...values) => {
  let i = 0;
  return () => values[i++] ?? 0;
};

let app;
before(async () => { app = await startServer(); });
after(async () => { await app.stop(); });

async function agedGuest() {
  const res = await app.call('POST', '/auth/guest', { body: {} });
  assert.equal(res.status, 200);
  await app.pool.query('UPDATE users SET created_at = NOW(3) - INTERVAL 1 HOUR WHERE id = ?', [Number(res.body.profile.userId)]);
  return res.body;
}

const setPowerCoins = (userId, n) => app.pool.query('UPDATE users SET power_coins = ? WHERE id = ?', [n, Number(userId)]);
const setCoins = (userId, n) => app.pool.query('UPDATE users SET coins = ? WHERE id = ?', [n, Number(userId)]);
const givePowerups = (userId, kind, n) => app.pool.query(
  'INSERT INTO powerups (user_id, kind, amount) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE amount = VALUES(amount)', [Number(userId), kind, n]);
const nextRun = (userId) => app.pool.query('UPDATE users SET last_run_at = NOW(3) - INTERVAL 1 HOUR WHERE id = ?', [Number(userId)]);

test('runs without powerup fields keep working and default to nothing used', () => {
  const run = validateRun(RUN);
  assert.equal(run.powerCoins, 0);
  assert.deepEqual(run.powerups, noPowerups());
});

test('power coins are capped by the distance flown', () => {
  const cap = maxPowerCoinsFor(RUN.distance);
  assert.equal(cap, Math.floor(RUN.distance / CHUNK_LENGTH) + 1);
  assert.equal(validateRun({ ...RUN, powerCoins: cap }).powerCoins, cap);
  assert.equal(validateRun({ ...RUN, powerCoins: cap + 1 }), null);
  for (const bad of [-1, 1.5, '2', null]) assert.equal(validateRun({ ...RUN, powerCoins: bad }), null);
});

test('powerup uses are validated by kind, type and duration', () => {
  assert.equal(validateRun({ ...RUN, powerups: { rocket: 1 } }), null);
  assert.equal(validateRun({ ...RUN, powerups: [] }), null);
  assert.equal(validateRun({ ...RUN, powerups: { jetpack: -1 } }), null);
  assert.equal(validateRun({ ...RUN, powerups: { jetpack: 1.5 } }), null);
  for (const k of POWERUP_ORDER) {
    const max = maxPowerupUses(k, RUN.duration);
    assert.equal(max, Math.floor(RUN.duration / POWERUPS[k].seconds) + 1);
    assert.equal(validateRun({ ...RUN, powerups: { [k]: max } }).powerups[k], max);
    assert.equal(validateRun({ ...RUN, powerups: { [k]: max + 1 } }), null);
  }
});

test('a jetpack raises the coin allowance by at least what all its coin lanes can pay', () => {
  const jet = POWERUPS.jetpack;
  const rows = Math.ceil((jet.seconds * jet.speed - jet.coinStart) / jet.coinSpacing) + 1;
  const trail = rows * jet.lanes * COIN_TYPES.gold.value * MULTIPLIER.max;
  assert.ok(jet.coinAllowance >= trail, `${jet.coinAllowance} < ${trail}`);
  const duration = 20;
  const base = { ...RUN, duration, distance: 1400, score: 1500, tunnels: 0, maxMultiplier: MULTIPLIER.max };
  const coins = Math.floor(coinAllowance(duration)) + 1000;
  const gold = Math.ceil(coins / (COIN_TYPES.gold.value * MULTIPLIER.max));
  const counts = { bronze: 0, silver: 0, gold, diamond: 0 };
  assert.equal(validateRun({ ...base, coins, coinsByType: counts }), null);
  assert.ok(validateRun({ ...base, coins, coinsByType: counts, powerups: { jetpack: 1 } }));
  assert.equal(powerupAllowance({ jetpack: 2, shield: 1 }), 2 * jet.coinAllowance + POWERUPS.shield.coinAllowance);
});

const fixed = (...values) => sequence(...values);

test('roulette wagers are validated and merged', () => {
  assert.deepEqual(cleanWager({ bets: [{ bet: 'red', stake: 10 }] }), { bets: [{ bet: 'red', pick: null, stake: 10 }], total: 10 });
  assert.deepEqual(
    cleanWager({ bets: [{ bet: 'number', pick: 7, stake: 25 }, { bet: 'number', pick: 7, stake: 10, extra: 1 }, { bet: 'odd', stake: 50 }] }),
    { bets: [{ bet: 'number', pick: 7, stake: 35 }, { bet: 'odd', pick: null, stake: 50 }], total: 85 },
  );
  const many = Array.from({ length: ROULETTE.maxBets + 1 }, (_, i) => ({ bet: 'number', pick: i % 37, stake: MIN_CHIP }));
  for (const bad of [
    null, [], {}, { bets: [] }, { bets: 'red' }, { bets: [null] }, { bets: [[]] }, { bets: [{ bet: 'red' }] },
    { bets: [{ bet: 'red', stake: MIN_CHIP - 1 }] }, { bets: [{ bet: 'red', stake: '10' }] }, { bets: [{ bet: 'red', stake: 10.5 }] },
    { bets: [{ bet: 'blue', stake: 10 }] }, { bets: [{ bet: 'number', stake: 10 }] }, { bets: [{ bet: 'number', pick: 37, stake: 10 }] },
    { bets: [{ bet: '__proto__', stake: 10 }] }, { bets: [{ bet: 'red', stake: ROULETTE.maxTotal }, { bet: 'black', stake: 10 }] }, { bets: many },
  ]) assert.equal(cleanWager(bad), null, JSON.stringify(bad)?.slice(0, 80));
});

test('the wheel has every number once and the classic colors', () => {
  assert.deepEqual([...ROULETTE.wheel].sort((a, b) => a - b), Array.from({ length: 37 }, (_, i) => i));
  assert.equal(ROULETTE.red.length, 18);
  assert.equal(pocketColor(0), 'green');
  assert.equal(Array.from({ length: 36 }, (_, i) => pocketColor(i + 1)).filter((c) => c === 'black').length, 18);
});

test('every bet wins on the right numbers and zero only pays a straight number', () => {
  const count = (bet, pick = null) => Array.from({ length: 37 }, (_, n) => n).filter((n) => betWins({ bet, pick }, n)).length;
  for (const bet of ['red', 'black', 'even', 'odd', 'low', 'high']) assert.equal(count(bet), 18, bet);
  for (const bet of ['dozen1', 'dozen2', 'dozen3']) assert.equal(count(bet), 12, bet);
  assert.equal(count('number', 0), 1);
  assert.ok(betWins({ bet: 'number', pick: 0 }, 0));
  for (const bet of Object.keys(ROULETTE.bets).filter((b) => b !== 'number')) assert.equal(betWins({ bet }, 0), false, bet);
  assert.ok(betWins({ bet: 'dozen2' }, 13) && betWins({ bet: 'dozen2' }, 24) && !betWins({ bet: 'dozen2' }, 25));
});

test('payouts follow the odds and only a straight hit rolls an item', () => {
  const n = ROULETTE.red[0];
  const wager = cleanWager({ bets: [{ bet: 'red', stake: 100 }, { bet: 'number', pick: n, stake: 50 }, { bet: 'dozen3', stake: 10 }] });
  const hit = rollRoulette(fixed(n, 0), wager);
  assert.equal(hit.number, n);
  assert.equal(hit.color, 'red');
  const expected = wager.bets.reduce((sum, b) => sum + (betWins(b, n) ? betPayout(b.bet, b.stake) : 0), 0);
  assert.equal(hit.payout, expected);
  assert.equal(hit.rarity, Object.keys(itemTier(50).weights)[0]);
  const zero = rollRoulette(fixed(0), wager);
  assert.equal(zero.payout, 0);
  assert.equal(zero.rarity, null);
  assert.ok(zero.bets.every((b) => !b.win && b.payout === 0));
});

test('every roulette round costs a table fee of the stake, rounded up', () => {
  assert.equal(ROULETTE.fee, 0.02);
  assert.equal(rouletteFee(10), 1);
  assert.equal(rouletteFee(925), 19);
  assert.equal(rouletteFee(5000), 100);
  const all = Array.from({ length: 37 }, (_, n) => ({ bet: 'number', pick: n, stake: 25 }));
  const wager = cleanWager({ bets: [...all, { bet: 'dozen1', stake: 100 }, { bet: 'dozen2', stake: 100 }, { bet: 'dozen3', stake: 100 }] });
  const best = Math.max(...Array.from({ length: 37 }, (_, n) => rollRoulette(fixed(n, 999), wager).payout));
  assert.ok(best - wager.total - rouletteFee(wager.total) < 0);
});

test('the item chance grows with the stake on the hit number and full coverage never guarantees one', () => {
  const n = 17;
  const small = cleanWager({ bets: [{ bet: 'number', pick: n, stake: MIN_CHIP }] });
  const big = cleanWager({ bets: [{ bet: 'number', pick: n, stake: ROULETTE.itemStake }] });
  assert.equal(rollRoulette(fixed(n, 999), small).rarity, null);
  assert.notEqual(rollRoulette(fixed(n, 999), big).rarity, null);
  assert.ok(itemChance(MIN_CHIP) < 0.1);
  assert.equal(itemChance(ROULETTE.itemStake), 1);
  assert.ok(Math.floor(ROULETTE.maxTotal / 37) < ROULETTE.itemStake);
});

test('item tiers grow with the stake on the number and figures need a big stake', () => {
  assert.equal(itemTier(MIN_CHIP - 1), null);
  assert.deepEqual(Object.keys(itemTier(MIN_CHIP).weights).sort(), ['common', 'rare']);
  const figureMin = Math.min(...ROULETTE.itemTiers.filter((t) => t.weights.mythic).map((t) => t.min));
  assert.ok(!itemTier(figureMin - 1).weights.mythic);
  assert.ok(itemTier(figureMin).weights.mythic > 0);
  assert.ok(ROULETTE.bets.number.payout < 36);
  assert.ok(ROULETTE.bets.red.payout < 2 && ROULETTE.bets.dozen1.payout < 3);
  for (const bet of Object.keys(ROULETTE.bets)) assert.ok(Number.isSafeInteger(betPayout(bet, 25)), bet);
});

test('roulette items prefer missing figures and refund duplicates', () => {
  const chars = ITEMS.filter((i) => i.category === 'character' && !i.default).map((i) => i.id);
  assert.ok(chars.length >= 4);
  for (const id of chars) assert.equal(getItem(id).rarity, 'mythic');
  assert.deepEqual(rouletteItem(() => 0, null, []), { item: null, duplicate: false, refund: 0 });
  assert.equal(rouletteItem(() => 0, 'mythic', chars.slice(1)).item.id, chars[0]);
  const dup = rouletteItem(() => 0, 'mythic', chars);
  assert.equal(dup.duplicate, true);
  assert.equal(dup.refund, RARITIES.mythic.refund);
  const rare = rouletteItem(() => 0, 'rare', []);
  assert.equal(rare.item.rarity, 'rare');
  assert.equal(rare.duplicate, false);
});

test('roulette takes coins, pays the odds and stores every spin', async () => {
  const g = await agedGuest();
  const uid = Number(g.profile.userId);
  assert.deepEqual(await app.call('POST', '/roulette', { token: g.token, body: { bets: [{ bet: 'blue', stake: 10 }] } }),
    { status: 400, body: { error: 'Ungültiger Einsatz' } });
  await setCoins(uid, 32);
  assert.deepEqual(await app.call('POST', '/roulette', { token: g.token, body: { bets: [{ bet: 'red', stake: 25 }, { bet: 'black', stake: 10 }] } }),
    { status: 400, body: { error: 'Zu wenig Münzen' } });
  let coins = 32;
  for (const bets of [[{ bet: 'black', stake: 10 }], [{ bet: 'number', pick: 7, stake: 10 }, { bet: 'odd', stake: 10 }]]) {
    const wager = cleanWager({ bets });
    const res = await app.call('POST', '/roulette', { token: g.token, body: { bets } });
    assert.equal(res.status, 200);
    const { number, color, payout, item, duplicate, refund, profile } = res.body;
    assert.equal(color, pocketColor(number));
    assert.equal(payout, wager.bets.reduce((sum, b) => sum + (betWins(b, number) ? betPayout(b.bet, b.stake) : 0), 0));
    if (number !== 7) assert.equal(item, null);
    else if (item && !duplicate) assert.ok(profile.inventory.includes(item.id));
    coins += payout + refund - wager.total - rouletteFee(wager.total);
    assert.equal(profile.coins, coins);
    assert.equal(profile.powerCoins, 0);
  }
  const rows = await app.pool.query('SELECT bet, pick, stake, coins_delta, bets, slot_ms FROM roulette_spins WHERE user_id = ? ORDER BY id', [uid]);
  assert.equal(rows.length, 2);
  assert.deepEqual([rows[0].bet, rows[0].pick, rows[0].stake], ['black', null, 10]);
  assert.deepEqual([rows[1].bet, rows[1].stake], ['multi', 20]);
  assert.equal(rows[0].slot_ms, PLAYTIME.spinSeconds * 1000);
  assert.equal(rows[0].coins_delta + rows[1].coins_delta, coins - 32);
});

test('covering every number always hits but only sometimes pays an item', async () => {
  const g = await agedGuest();
  const uid = Number(g.profile.userId);
  await setCoins(uid, 400);
  const bets = Array.from({ length: 37 }, (_, n) => ({ bet: 'number', pick: n, stake: 10 }));
  const res = await app.call('POST', '/roulette', { token: g.token, body: { bets } });
  assert.equal(res.status, 200);
  const { payout, item, duplicate, refund, profile } = res.body;
  assert.equal(payout, 10 * ROULETTE.bets.number.payout);
  assert.equal(profile.coins, 400 - 370 - rouletteFee(370) + payout + refund);
  if (!item) return;
  assert.ok(['common', 'rare'].includes(item.rarity));
  assert.equal(profile.inventory.includes(item.id), true);
  if (!duplicate) {
    const [row] = await app.pool.query('SELECT item_id FROM roulette_spins WHERE user_id = ?', [uid]);
    assert.equal(row.item_id, item.id);
  }
});

test('parallel roulette spins never overspend coins', async () => {
  const g = await agedGuest();
  const uid = Number(g.profile.userId);
  await setCoins(uid, 50);
  const results = await Promise.all([0, 1, 2, 3, 4].map(() => app.call('POST', '/roulette', { token: g.token, body: { bets: [{ bet: 'odd', stake: 20 }] } })));
  const ok = results.filter((r) => r.status === 200);
  assert.ok(ok.length >= 2);
  assert.ok(results.filter((r) => r.status !== 200).every((r) => r.body.error === 'Zu wenig Münzen'));
  const [u] = await app.pool.query('SELECT coins FROM users WHERE id = ?', [uid]);
  assert.equal(u.coins, 50 + ok.reduce((sum, r) => sum + r.body.payout - 20 - r.body.fee, 0));
  assert.ok(u.coins >= 0);
});

test('runs credit power coins and consume the powerups they used', async () => {
  const g = await agedGuest();
  const uid = g.profile.userId;
  const missing = await app.call('POST', '/runs', { token: g.token, body: { ...RUN, powerups: { shield: 1 } } });
  assert.deepEqual(missing, { status: 400, body: { error: 'Powerup nicht vorhanden' } });
  await givePowerups(uid, 'shield', 2);
  await givePowerups(uid, 'jetpack', 1);
  const res = await app.call('POST', '/runs', { token: g.token, body: { ...RUN, powerCoins: 2, powerups: { shield: 2, jetpack: 1 } } });
  assert.equal(res.status, 200);
  assert.equal(res.body.profile.powerCoins, 2);
  assert.deepEqual(res.body.profile.powerups, noPowerups());
  const [run] = await app.pool.query('SELECT power_coins, powerups FROM runs WHERE user_id = ?', [Number(uid)]);
  assert.equal(run.power_coins, 2);
  const used = typeof run.powerups === 'string' ? JSON.parse(run.powerups) : run.powerups;
  assert.deepEqual(used, { ...noPowerups(), shield: 2, jetpack: 1 });
  await nextRun(uid);
  const again = await app.call('POST', '/runs', { token: g.token, body: { ...RUN, powerups: { jetpack: 1 } } });
  assert.equal(again.status, 400);
});

test('deleting a player removes powerups and roulette spins', async () => {
  const g = await agedGuest();
  const uid = Number(g.profile.userId);
  await givePowerups(uid, 'magnet', 1);
  await setCoins(uid, 11);
  assert.equal((await app.call('POST', '/roulette', { token: g.token, body: { bets: [{ bet: 'red', stake: 10 }] } })).status, 200);
  assert.equal((await app.call('POST', '/account/delete', { token: g.token, body: {} })).status, 200);
  const [p] = await app.pool.query('SELECT COUNT(*) AS n FROM powerups WHERE user_id = ?', [uid]);
  const [r] = await app.pool.query('SELECT COUNT(*) AS n FROM roulette_spins WHERE user_id = ?', [uid]);
  assert.equal(Number(p.n) + Number(r.n), 0);
});
