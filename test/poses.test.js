import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ACTIONS, pose } from '../public/poses.js';

test('every action the world knows has a pose with sane numbers', () => {
  const world = readFileSync(new URL('../src/world.js', import.meta.url), 'utf8');
  const types = new Set([...world.matchAll(/add\([^\n]*?, '(\w+)'[,)]/g)].map((m) => m[1]).concat(['sky', 'hum', 'pebble', 'dance', 'hug', 'kiss', 'lean']));
  for (const t of ['go', 'explore']) types.delete(t); // walking is drawn from the movement itself
  assert.ok(types.size > 18, [...types].join());
  for (const t of types) assert.ok(ACTIONS.includes(t), `no pose for ${t}`);
  for (const t of ACTIONS) for (let s = 0; s < 8; s += 0.1) for (const [k, v] of Object.entries(pose(t, s))) if (typeof v === 'number') assert.ok(Number.isFinite(v) && Math.abs(v) < 4, `${t}.${k} = ${v}`);
});
