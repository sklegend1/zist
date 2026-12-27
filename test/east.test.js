import assert from 'node:assert/strict';
import test from 'node:test';
import { fade, Mind } from '../src/mind.js';
import { SIZE, World } from '../src/world.js';
import { act } from './helpers.js';

const blank = () => ({ name: 'Ash', felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] });
const seeds = Array.from({ length: 20 }, (_, i) => i + 1);

test('a bridge one tile wide is the only way between two islands', () => {
  for (const seed of seeds) {
    const w = new World(seed), { a, b, z } = w.bridge;
    assert.ok(b - a >= 4 && b - a <= 24, `seed ${seed}: ${b - a}`);
    assert.ok(w.walkable(a, z) && w.walkable(b, z), `ends clear, seed ${seed}`);
    const path = w.search({ x: a, z }, { x: b, z });
    assert.ok(path && path.length < 30);
    for (let x = a + 1; x < b; x++) assert.equal(w.tiles[z][x], 'bridge');
    w.tiles[z][a + 2] = 'sea';
    assert.equal(w.search({ x: a, z }, { x: b, z }), null, `seed ${seed} has another way across`);
  }
});

test('everyone is born on the first island; the four strange plants grow only on the other', () => {
  for (const seed of seeds) {
    const w = new World(seed, 0, 10, 2, seed * 31);
    for (const c of w.beings) assert.ok(c.x < SIZE);
    for (const t of w.things.filter((x) => x.kind === 'plant' && x.species !== 6)) assert.equal(t.x >= SIZE, t.species > 6);
    for (let k = 7; k < 11; k++) assert.ok(w.things.filter((t) => t.species === k).length >= 3);
    assert.ok(w.things.some((t) => t.kind === 'plant' && t.species > 6 && w.search(w.me, t)), 'reachable on foot');
  }
});

test('crossing wakes the senses, is remembered, and leads both ways', () => {
  const w = new World(3), me = w.me, { a, b, z } = w.bridge;
  Object.assign(me, { x: a, z, dopamine: 20 });
  w.look();
  const text = act(w, me, /^cross the narrow bridge/);
  assert.match(text, /You arrived\..* You felt awake/);
  assert.ok(Math.abs(me.x - b) <= 1 && me.dopamine > 25);
  act(w, me, /^cross the narrow bridge/);
  assert.ok(Math.abs(me.x - a) <= 1);
});

test('the far plants heal, warm and feed', () => {
  const w = new World(3), me = w.me;
  const eat = (kind) => { Object.assign(me, { held: [w.species.find((s) => s.far && s.effect.kind === kind).id], energy: 20, health: 30, warmth: 20 }); act(w, me, /you carry$/); };
  eat('heal'); assert.ok(me.health > 65);
  eat('warm'); assert.ok(me.warmth > 80);
  eat('food'); assert.ok(me.energy > 75);
  eat('poison'); assert.ok(me.dead === 'poison');
});

test('under the mushroom learned things leave the prompt and return one by one, without a word about it', () => {
  const l = blank();
  for (let i = 0; i < 12; i++) l.felt[`eating the thing ${i}`] = { key: `eating the thing ${i}`, felt: `FELT${i}` };
  Object.assign(l, { views: { 'the other creature': 'VIEW' }, words: 'WORDS', instincts: [{ about: 'making a fire', urge: 'seek' }], told: [{ from: 'x', text: 'TOLD' }], recent: ['RECENT'] });
  const left = (haze) => Object.keys(fade(l, haze).felt).length;
  assert.deepEqual([left(1), left(0)], [0, 12]);
  const steps = [0.8, 0.6, 0.4, 0.2, 0.05].map(left);
  assert.deepEqual(steps, [...steps].sort((x, y) => x - y));
  assert.ok(steps[1] > 0 && steps[1] < 12 && steps.at(-1) === 12);
  const w = new World(2), m = new Mind({ model: 'm' }), options = w.options(), sober = m.prompt(w, options, l);
  w.me.trip = w.tick + 48;
  const high = m.prompt(w, options, l);
  assert.ok(/FELT0/.test(sober) && !/FELT|VIEW|WORDS|TOLD|[Ii]nstinct/.test(high) && /RECENT/.test(high));
  const known = new Set(sober.split('\n'));
  for (const line of high.split('\n')) assert.ok(known.has(line) || known.has(line.replace(/$/, ' (instinct: this is good for you)')), `added: ${line}`);
  assert.equal(Object.keys(l.felt).length, 12, 'nothing is truly lost');
});
