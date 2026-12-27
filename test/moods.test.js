import assert from 'node:assert/strict';
import test from 'node:test';
import { bondWith, longing } from '../src/moods.js';
import { World } from '../src/world.js';
import { act } from './helpers.js';

// Each test is something known of people, played out on the island.
const well = (c) => Object.assign(c, { energy: 80, water: 80, warmth: 100, health: 100 });
function together(count = 2) {
  const w = new World(3, 0, 60, count, 5);
  for (const b of w.beings) Object.assign(b, { x: w.beings[0].x, z: w.beings[0].z, dopamine: 42 });
  const live = (ticks, each) => { for (let i = 0; i < ticks; i++) { each?.(i); w.advance(); for (const c of w.beings) if (!c.dead) { w.as(c).pass(false); well(c); } } };
  const hug = (a, who = '') => { const d = a.dopamine, o = a.oxytocin; act(w, a, new RegExp(`^hug the ${who}`)); well(a); return { dopamine: a.dopamine - d, oxytocin: a.oxytocin - o }; };
  return { w, live, hug, a: w.beings[0], b: w.beings[1], c: w.beings[2] };
}
const couple = (days = 4) => { const t = together(); t.live(96 * days, (i) => { if (i % 16 === 0) t.hug(i % 32 ? t.a : t.b); }); return t; };

test('the first embrace thrills; soon it is simply expected', () => {
  const { live, hug, a } = together(), felt = [];
  for (let i = 0; i < 6; i++) { felt.push(hug(a).dopamine); live(2); }
  assert.ok(felt[0] > 10 && felt[1] < felt[0] / 2 && Math.abs(felt[5]) < 2, felt.map((x) => x.toFixed(1)).join(' '));
});

test('an old love no longer lifts dopamine, but a new face does', () => {
  const { live, hug, a } = together(3);
  live(96 * 3, (i) => { if (i % 12 === 0) hug(a, 'blue'); });
  const old = hug(a, 'blue').dopamine, fresh = hug(a, 'pink').dopamine;
  assert.ok(fresh > old * 3 && fresh > 8, `${old} ${fresh}`);
});

test('the same touch means more from someone trusted, and nothing good from one who does harm', () => {
  const stranger = together(), lover = couple();
  lover.live(24);
  const s = stranger.hug(stranger.a).oxytocin, l = lover.hug(lover.a).oxytocin;
  assert.ok(l > s * 1.2, `${s} ${l}`);
  const { w, a, b } = stranger;
  for (let i = 0; i < 2; i++) act(w, b, /^strike/);
  well(a);
  a.oxytocin = 20;
  act(w, b, /^hug/);
  assert.ok(a.oxytocin < 20 && bondWith(a, b.i) < 0);
});

test('love cannot be hugged into boredom relief: a couple that never moves grows dull', () => {
  const { a } = couple();
  assert.ok(a.dopamine < 32 && a.oxytocin > 35, `D${a.dopamine} O${a.oxytocin}`);
});

test('a bond grows over days, and one blow wounds what took days to build', () => {
  const early = couple(0.5), late = couple(4), was = bondWith(late.a, 1);
  assert.ok(bondWith(early.a, 1) < was && was > 0.7);
  act(late.w, late.b, /^strike/);
  assert.ok(bondWith(late.a, 1) < was - 0.4);
});

test('parting brings longing below that of a loner, reunion brings joy', () => {
  const { w, live, a, b } = couple(), home = { x: a.x, z: a.z };
  a.x = a.x > 25 ? 8 : 40;
  live(96 * 2);
  const alone = new World(3, 0, 60, 1, 5);
  assert.ok(longing(a, w.tick) > 0.4 && a.oxytocin < alone.me.oxytocin);
  const before = { d: a.dopamine, o: a.oxytocin };
  Object.assign(a, home);
  live(1);
  assert.ok(a.dopamine > before.d + 8 && a.oxytocin > before.o + 6);
  assert.ok(b.dopamine > 0);
});

test('grief: worst at first, and it eases over days', () => {
  const { w, live, a, b } = couple();
  b.health = 1;
  w.as(b);
  w.damage('thirst', 5, b);
  live(96);
  const first = longing(a, w.tick);
  live(96 * 5);
  assert.ok(first > 0.5 && longing(a, w.tick) < first / 2);
});

test('a missing pleasure hurts: finding the fruit gone lowers the mood', () => {
  const { w, a } = together(), food = w.species.find((s) => s.effect.kind === 'food');
  for (let i = 0; i < 4; i++) { a.held = [food.id]; a.energy = 30; act(w, a, /you carry$/); }
  const t = w.things.find((x) => x.species === food.id);
  Object.assign(a, { x: t.x + 1, z: t.z });
  if (!w.walkable(a.x, a.z)) a.x = t.x - 1;
  const option = w.as(a).options().find((o) => o.type === 'eat' && o.arg.thing === t);
  t.ready = w.tick + 50;
  const before = a.dopamine, run = w.act(option);
  while (!run.next().done);
  assert.ok(a.dopamine < before - 2);
});

test('help in need binds more than a gift in plenty', () => {
  const gain = (energy) => { const { w, a, b } = together(); a.held = [3]; b.energy = energy; act(w, a, /^give a /); return bondWith(b, 0); };
  assert.ok(gain(10) > gain(90) * 1.5);
});
