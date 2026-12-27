import assert from 'node:assert/strict';
import test from 'node:test';
import { generation } from '../src/life.js';
import { World } from '../src/world.js';

const seeds = Array.from({ length: 12 }, (_, i) => i + 1);

test('same seed gives the same place, another life another birthplace', () => {
  const a = new World(3, 0), b = new World(3, 0), c = new World(3, 1);
  assert.deepEqual(a.things, b.things);
  assert.deepEqual(a.species, c.species);
  assert.deepEqual(a.tiles, c.tiles);
  assert.notDeepEqual([a.me.x, a.me.z], [c.me.x, c.me.z]);
});

test('every world has a pool and ripe food within walking reach', () => {
  for (const seed of seeds) {
    const w = new World(seed);
    const pools = w.tiles.flatMap((row, z) => row.map((t, x) => ({ t, x, z }))).filter((p) => p.t === 'pool');
    assert.ok(pools.some((p) => w.search(w.me, p)), `pool in seed ${seed}`);
    assert.ok(w.things.some((t) => t.kind === 'plant' && w.species[t.species].effect.kind === 'food' && w.search(w.me, t)), `food in seed ${seed}`);
  }
});

test('option labels are unique and never leak hidden effects', () => {
  const w = new World(2, 0, 10, 2);
  const labels = w.options().map((o) => o.label);
  assert.equal(new Set(labels).size, labels.length);
  assert.ok(!/poison|food|juicy/.test(labels.join()));
});

test('an idle creature dies', async () => {
  const [life] = await generation({ seed: 1, minds: [{ decide: async (w, o) => ({ thought: '', option: o.find((x) => x.type === 'rest') }) }] });
  assert.notEqual(life.cause, 'old age');
  assert.ok(life.days < 3);
});
