import { readFile } from 'node:fs/promises';
import mariadb from 'mariadb';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db.js';
import { createApp } from '../src/app.js';

export const PROFILE_KEYS = ['bestDistance', 'coins', 'consent', 'equipped', 'highscore', 'inventory', 'playTime', 'powerCoins', 'powerups', 'totalRuns', 'userId', 'username'];

const TABLES = ['player_archive_days', 'player_archive', 'decisions', 'player_profiles', 'play_sessions', 'events', 'roulette_spins', 'powerups', 'spins', 'runs', 'loadout', 'inventory', 'sessions', 'users'];

export async function resetDatabase(config) {
  const sql = await readFile(new URL('../sql/schema.sql', import.meta.url), 'utf8');
  const conn = await mariadb.createConnection({ ...config.db, multipleStatements: true });
  try {
    await conn.query(`DROP TABLE IF EXISTS ${TABLES.join(', ')}`);
    await conn.query(sql);
  } finally {
    await conn.end();
  }
}

export async function startServer({ geo } = {}) {
  const config = loadConfig({ ...process.env, NODE_ENV: 'test' });
  await resetDatabase(config);
  const pool = createPool(config.db);
  const server = createApp({ pool, config, geo }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function call(method, path, { body, token, raw, headers } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    return { status: res.status, body: await res.json() };
  }

  const consent = (token, flags = {}) => call('POST', '/consent', {
    token, body: { stats: false, personal: false, adult: false, ...flags },
  });

  async function stop() {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }

  return { base, call, consent, pool, config, stop };
}
