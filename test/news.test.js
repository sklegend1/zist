import assert from 'node:assert/strict';
import test from 'node:test';
import { doing, news } from '../public/news.js';
import { World } from '../src/world.js';

const names = ['Ash', 'Reed'];
const e = (who, kind, text, detail = '') => ({ who, kind, text, detail });
const lines = (log, who = 0) => news(log, who, names).map((n) => `${n.text}${n.count > 1 ? ` x${n.count}` : ''}|${n.mood}`);

test('news is short, says how it turned out, and folds repeats', () => {
  assert.deepEqual(lines([
    e(0, 'drink', 'drink from the still pool', 'Clear water.'),
    e(1, 'plant', 'plant a seed of the hairy white gourd here'),
    e(0, 'say', 'hello'),
    e(0, 'eat', 'eat the thorny red cone Reed planted', 'It is good.'),
    e(0, 'tend', 'tend the unripe hairy white gourd you planted', 'ok'),
    e(0, 'tend', 'tend the unripe hairy white gourd you planted', 'ok'),
    e(0, 'eat', 'eat the glossy orange cone', 'Your throat burns and your limbs shake.'),
    e(0, 'rest', 'rest here', 'You rested.'),
  ]), ['Drank fresh water|good', "Ate thorny red cone (Reed's crop)|good", 'Tended hairy white gourd x2|', 'Ate glossy orange cone: poisonous!|bad']);
});

test('what others do to a creature is its news too', () => {
  const log = [e(0, 'strike', 'strike Reed', 'You hit Reed.'), e(0, 'give', 'give a hairy white gourd to Reed', 'ok'), e(0, 'snatch', 'snatch food from Reed', 'You took it.')];
  assert.deepEqual(lines(log, 1), ['Struck by Ash|bad', 'Got a gift from Ash|good', 'Robbed by Ash|bad']);
  assert.deepEqual(lines(log, 0), ['Struck Reed|bad', 'Gave hairy white gourd to Reed|good', 'Stole food from Reed|bad']);
});

test('every action the world offers has a readable phrase', () => {
  for (let seed = 1; seed < 6; seed++) {
    const w = new World(seed, 0, 10, 2), [a, b] = w.beings;
    Object.assign(a, { held: [0], seeds: [1], sticks: 7, x: b.x, z: b.z });
    b.held = [2];
    // The fallback just repeats the label, so any phrase must differ from it.
    for (const o of w.as(a).options()) { const label = w.named(o.label, a); assert.notEqual(doing(label).toLowerCase(), label.toLowerCase()); }
  }
});
