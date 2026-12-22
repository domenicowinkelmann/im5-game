import { Router } from 'express';
import { randomBytes, randomInt } from 'node:crypto';
import { SLOT, DOUBLE, PLAYTIME, EVENT_LIMITS, POWERUP_ORDER, cleanEvent } from '../../../src/shared/economy.js';
import { rollSlot, rollRoulette, cleanWager, rouletteItem, rouletteFee } from '../../../src/shared/slots.js';
import { getItem } from '../../../src/shared/items.js';
import { validateRun, fitsElapsed } from '../../../src/shared/runs.js';
import { tx, withConn, lockUser } from '../db.js';
import { ApiError, MSG } from '../errors.js';
import { loadProfile, ownedItems, powerupCounts } from '../profile.js';

const RUN_ID = /^[A-Za-z0-9_-]{22}$/;

export function gameRoutes({ pool, limits, auth }) {
  const r = Router();

  r.get('/health', async (req, res) => {
    try {
      await pool.query('SELECT 1');
    } catch {
      throw new ApiError(503, MSG.dbDown);
    }
    res.json({ ok: true });
  });

  r.get('/me', auth, async (req, res) => {
    res.json(await withConn(pool, (conn) => loadProfile(conn, req.user.id)));
  });

  r.post('/runs', auth, limits.play, async (req, res) => {
    const run = validateRun(req.body);
    if (!run) throw new ApiError(400, MSG.runRejected);
    const uid = req.user.id;
    res.json(await tx(pool, async (conn) => {
      const user = await lockUser(conn, uid,
        'highscore, session_no, TIMESTAMPDIFF(MICROSECOND, COALESCE(last_run_at, created_at), NOW(3)) / 1000000 AS elapsed');
      if (!fitsElapsed(run.duration, Number(user.elapsed))) throw new ApiError(400, MSG.runRejected);
      const owned = await powerupCounts(conn, uid);
      if (POWERUP_ORDER.some((k) => run.powerups[k] > owned[k])) throw new ApiError(400, MSG.powerupMissing);
      for (const k of POWERUP_ORDER) {
        if (run.powerups[k] > 0) {
          await conn.query('UPDATE powerups SET amount = amount - ? WHERE user_id = ? AND kind = ?', [run.powerups[k], uid, k]);
        }
      }
      const runId = randomBytes(16).toString('base64url');
      const durationMs = Math.round(run.duration * 1000);
      await conn.query(
        `INSERT INTO runs (public_id, user_id, session_no, distance, score, coins, duration_ms, max_multiplier, tunnels, cause,
           coins_by_type, power_coins, powerups)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [runId, uid, user.session_no, run.distance, run.score, run.coins, durationMs,
          run.maxMultiplier, run.tunnels, run.cause, JSON.stringify(run.coinsByType), run.powerCoins, JSON.stringify(run.powerups)],
      );
      await conn.query(
        `UPDATE users SET coins = coins + ?, power_coins = power_coins + ?, total_runs = total_runs + 1, play_flight_ms = play_flight_ms + ?,
           highscore = GREATEST(highscore, ?), best_distance = GREATEST(best_distance, ?), last_run_at = NOW(3)
         WHERE id = ?`,
        [run.coins, run.powerCoins, durationMs, run.score, run.distance, uid],
      );
      return { runId, newHighscore: run.score > user.highscore, profile: await loadProfile(conn, uid) };
    }));
  });

  r.post('/runs/:id/double', auth, limits.play, async (req, res) => {
    const publicId = req.params.id;
    if (!RUN_ID.test(publicId)) throw new ApiError(404, MSG.runNotFound);
    const uid = req.user.id;
    res.json(await tx(pool, async (conn) => {
      await lockUser(conn, uid);
      const [run] = await conn.query(
        `SELECT id, coins, doubled, TIMESTAMPDIFF(MICROSECOND, created_at, NOW(3)) / 1000000 AS age
         FROM runs WHERE public_id = ? AND user_id = ? FOR UPDATE`,
        [publicId, uid],
      );
      if (!run) throw new ApiError(404, MSG.runNotFound);
      if (run.doubled) throw new ApiError(409, MSG.alreadyClaimed);
      if (run.coins <= 0) throw new ApiError(400, MSG.nothingToDouble);
      if (Number(run.age) < DOUBLE.minDelaySeconds) throw new ApiError(409, MSG.tooEarly);
      if (Number(run.age) > DOUBLE.windowSeconds) throw new ApiError(410, MSG.expired);
      const [{ n }] = await conn.query(
        'SELECT COUNT(*) AS n FROM runs WHERE user_id = ? AND doubled_at > NOW(3) - INTERVAL 1 DAY',
        [uid],
      );
      if (n >= DOUBLE.maxPerDay) throw new ApiError(429, MSG.dailyLimit);
      await conn.query('UPDATE runs SET doubled = 1, doubled_at = NOW(3) WHERE id = ?', [run.id]);
      await conn.query('UPDATE users SET coins = coins + ? WHERE id = ?', [run.coins, uid]);
      return { profile: await loadProfile(conn, uid) };
    }));
  });

  const addPowerups = async (conn, uid, won) => {
    for (const k of POWERUP_ORDER) {
      if (won[k] > 0) {
        await conn.query(
          'INSERT INTO powerups (user_id, kind, amount) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE amount = amount + VALUES(amount)',
          [uid, k, won[k]],
        );
      }
    }
  };

  const slotTime = async (conn, table, uid) => {
    const [{ gap_ms: gapMs }] = await conn.query(
      `SELECT TIMESTAMPDIFF(MICROSECOND, MAX(created_at), NOW(3)) DIV 1000 AS gap_ms FROM ${table} WHERE user_id = ?`,
      [uid],
    );
    return gapMs !== null && gapMs <= PLAYTIME.slotGapSeconds * 1000 ? gapMs : PLAYTIME.spinSeconds * 1000;
  };

  r.post('/spin', auth, limits.play, async (req, res) => {
    const uid = req.user.id;
    res.json(await tx(pool, async (conn) => {
      const user = await lockUser(conn, uid, 'power_coins, session_no');
      if (user.power_coins < SLOT.cost) throw new ApiError(400, MSG.notEnoughPowerCoins);
      const slotMs = await slotTime(conn, 'spins', uid);
      const spin = rollSlot(randomInt);
      await addPowerups(conn, uid, spin.won);
      await conn.query(
        'UPDATE users SET power_coins = power_coins - ?, play_slot_ms = play_slot_ms + ? WHERE id = ?',
        [SLOT.cost, slotMs, uid],
      );
      await conn.query(
        `INSERT INTO spins (user_id, session_no, outcome, reels, item_id, duplicate, coins_delta, won, slot_ms)
         VALUES (?, ?, ?, ?, NULL, 0, 0, ?, ?)`,
        [uid, user.session_no, spin.count > 0 ? 'win' : 'nothing', JSON.stringify(spin.reels), JSON.stringify(spin.won), slotMs],
      );
      return { reels: spin.reels, won: spin.won, count: spin.count, profile: await loadProfile(conn, uid) };
    }));
  });


  r.post('/roulette', auth, limits.play, async (req, res) => {
    const wager = cleanWager(req.body);
    if (!wager) throw new ApiError(400, MSG.badBet);
    const uid = req.user.id;
    res.json(await tx(pool, async (conn) => {
      const user = await lockUser(conn, uid, 'coins, session_no');
      const fee = rouletteFee(wager.total);
      if (user.coins < wager.total + fee) throw new ApiError(400, MSG.notEnoughCoins);
      const slotMs = await slotTime(conn, 'roulette_spins', uid);
      const spin = rollRoulette(randomInt, wager);
      const { item, duplicate, refund } = rouletteItem(randomInt, spin.rarity, await ownedItems(conn, uid));
      if (item && !duplicate) await conn.query('INSERT IGNORE INTO inventory (user_id, item_id) VALUES (?, ?)', [uid, item.id]);
      const delta = spin.payout + refund - wager.total - fee;
      await conn.query('UPDATE users SET coins = coins + ?, play_slot_ms = play_slot_ms + ? WHERE id = ?', [delta, slotMs, uid]);
      const single = wager.bets.length === 1 ? wager.bets[0] : null;
      await conn.query(
        `INSERT INTO roulette_spins (user_id, session_no, segment, outcome, bet, pick, stake, won, item_id, coins_delta, bets, slot_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uid, user.session_no, spin.number, spin.payout > 0 ? 'win' : 'lose', single?.bet ?? 'multi', single?.pick ?? null,
          wager.total, JSON.stringify({ coins: spin.payout }), item?.id ?? null, delta, JSON.stringify(spin.bets), slotMs],
      );
      return {
        number: spin.number, color: spin.color, bets: spin.bets, payout: spin.payout, fee,
        item, duplicate, refund, profile: await loadProfile(conn, uid),
      };
    }));
  });


  r.post('/equip', auth, limits.play, async (req, res) => {
    const itemId = req.body?.itemId;
    const item = typeof itemId === 'string' ? getItem(itemId) : undefined;
    const uid = req.user.id;
    res.json(await withConn(pool, async (conn) => {
      if (!item || !(await ownedItems(conn, uid)).includes(itemId)) throw new ApiError(400, MSG.notOwned);
      await conn.query(
        `INSERT INTO loadout (user_id, category, item_id) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE item_id = VALUES(item_id)`,
        [uid, item.category, itemId],
      );
      return { profile: await loadProfile(conn, uid) };
    }));
  });

  r.post('/events', auth, limits.events, async (req, res) => {
    const { name, data } = req.body ?? {};
    const event = cleanEvent(name, data);
    if (!event) throw new ApiError(400, MSG.badEvent);
    if (data != null && Buffer.byteLength(JSON.stringify(data)) > EVENT_LIMITS.maxBytes) throw new ApiError(400, MSG.badEvent);
    await pool.query(
      'INSERT INTO events (user_id, name, data) SELECT id, ?, ? FROM users WHERE id = ? AND consent_stats = 1',
      [event.name, event.data && JSON.stringify(event.data), req.user.id],
    );
    res.json({ ok: true });
  });

  return r;
}
