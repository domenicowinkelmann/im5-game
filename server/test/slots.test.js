import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { rollSlot, isPowerSymbol } from '../../src/shared/slots.js';
import { SLOT, SLOT_SYMBOLS, POWERUPS, POWERUP_ORDER } from '../../src/shared/economy.js';

const firstThen = (value, rest = () => 0) => {
  let used = false;
  return (max) => {
    if (used) return rest(max);
    used = true;
    return value;
  };
};

const total = (won) => Object.values(won).reduce((a, b) => a + b, 0);

test('the weight table maps to every win count', () => {
  let offset = 0;
  for (const [count, weight] of SLOT.wins) {
    assert.equal(rollSlot(firstThen(offset)).count, count);
    assert.equal(rollSlot(firstThen(offset + weight - 1)).count, count);
    offset += weight;
  }
});

test('every powerup symbol on the line is one powerup and the rest are distinct fillers', () => {
  for (let i = 0; i < 3000; i++) {
    const spin = rollSlot(randomInt);
    assert.equal(spin.reels.length, 3);
    assert.ok(spin.reels.every((s) => SLOT_SYMBOLS.includes(s)));
    assert.equal(spin.reels.filter(isPowerSymbol).length, spin.count);
    assert.equal(total(spin.won), spin.count);
    assert.ok(spin.count >= 0 && spin.count <= 3);
    for (const k of POWERUP_ORDER) assert.equal(spin.reels.filter((s) => s === POWERUPS[k].icon).length, spin.won[k]);
    const fillers = spin.reels.filter((s) => !isPowerSymbol(s));
    assert.equal(new Set(fillers).size, fillers.length);
  }
});

test('a spin never pays more than three powerups', () => {
  assert.equal(Math.max(...SLOT.wins.map(([count]) => count)), 3);
  assert.equal(SLOT.cost, 1);
});

test('a spin pays at most half a powerup on average and most spins pay nothing', () => {
  const sum = SLOT.wins.reduce((s, [, w]) => s + w, 0);
  const mean = SLOT.wins.reduce((s, [count, w]) => s + count * w, 0) / sum;
  assert.ok(mean <= 0.5, `mean ${mean}`);
  assert.ok(SLOT.wins.find(([count]) => count === 0)[1] / sum > 0.5);
});

test('distribution follows the weights', () => {
  const n = 20000;
  const counts = new Map();
  for (let i = 0; i < n; i++) {
    const { count } = rollSlot(randomInt);
    counts.set(count, (counts.get(count) ?? 0) + 1);
  }
  const sum = SLOT.wins.reduce((s, [, w]) => s + w, 0);
  for (const [count, weight] of SLOT.wins) {
    const expected = n * (weight / sum);
    const got = counts.get(count) ?? 0;
    assert.ok(Math.abs(got - expected) < 5 * Math.sqrt(expected) + 5, `${count}: ${got} vs ${expected}`);
  }
});
