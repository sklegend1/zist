import assert from 'node:assert/strict';
import test from 'node:test';
import { doing, news } from '../public/news.js';
import { generation } from '../src/life.js';
import { Mind } from '../src/mind.js';
import { RAW, ROAST, World } from '../src/world.js';
import { act } from './helpers.js';

const blank = () => ({ name: 'Ash', felt: {}, recent: [], views: {}, seen: {}, told: [], tales: [], words: '', instincts: [] });
// A world with exactly one beast, standing beside the creature on open grass.
function meet(kind, seed = 2) {
  const w = new World(seed), me = w.me;
  const z = w.tiles.findIndex((row, i) => i > 25 && /(grass,){7}/.test(row.join()) && row.some((t, x) => [0, 1, 2, 3, 4].every((k) => w.tiles[i][x + k] === 'grass' && w.walkable(x + k, i))));
  const x = w.tiles[z].findIndex((t, i) => [0, 1, 2, 3, 4].every((k) => w.tiles[z][i + k] === 'grass' && w.walkable(i + k, z)));
  Object.assign(me, { x, z });
  w.beasts.list = [];
  w.beasts.add(w.beasts.kinds[kind], { x: x + 1, z });
  return { w, me, a: w.beasts.list[0] };
}

test('names show size and coat only, so no word tells hunter from grazer', () => {
  const wild = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const { kinds } = new World(seed).beasts;
    assert.deepEqual(kinds.map((k) => k.name.replace(/^(small|large) (striped|spotted|dusky|pale) beast$/, 'ok')), ['ok', 'ok', 'ok', 'ok']);
    for (const k of kinds.filter((x) => x.wild)) wild.add(k.coat);
  }
  assert.equal(wild.size, 4);
});

test('nobody is born beside a hunter, and beasts keep off the bridge', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const w = new World(seed, 0, 10, 3);
    for (const a of w.beasts.list.filter((x) => x.kind.wild)) for (const b of w.beings) assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) >= 13);
    for (let i = 0; i < 200; i++) w.advance();
    for (const a of w.beasts.list) assert.ok(w.walkable(a.x, a.z) && w.tiles[a.z][a.x] !== 'bridge');
  }
});

test('a hungry hunter bites, which hurts, interrupts and is remembered', () => {
  const { w, me, a } = meet(3);
  a.hunger = 90;
  w.advance();
  assert.ok(me.health <= 88 && me.struck);
  assert.match(me.inbox.at(-1), /^The large \w+ beast bit you!/);
  assert.equal(me.lessons[0].key, `meeting the ${a.kind.name}`);
  assert.equal(w.happened[0].kind, 'bitten');
});

test('fire and shelter keep hunters off', () => {
  for (const guard of ['fires', 'shelters']) {
    const { w, me, a } = meet(3);
    w[guard].push({ x: me.x, z: me.z, by: 0, watchers: [], until: 999 });
    a.hunger = 90;
    for (let i = 0; i < 10; i++) w.advance();
    assert.equal(me.health, 100, guard);
  }
});

test('either sort can be hunted; its meat can be roasted and eaten, and leaves no seed', () => {
  for (const kind of [1, 3]) {
    const { w, me, a } = meet(kind);
    Object.assign(me, { sticks: 6, energy: 60 });
    for (let i = 0; i < 8 && a.hp > 0; i++) {
      Object.assign(a, { x: me.x + 1, z: me.z });
      act(w, me, /^strike the large/);
      me.health = 100;
    }
    assert.ok(a.hp <= 0 && w.beasts.carcasses.length === 1);
    Object.assign(me, w.beasts.carcasses[0].x === me.x ? {} : { x: w.beasts.carcasses[0].x, z: w.beasts.carcasses[0].z });
    act(w, me, /^take meat from the dead large/);
    assert.deepEqual(me.held, [RAW, RAW, RAW]);
    act(w, me, /^make a fire/);
    act(w, me, /^hold the raw meat over the fire/);
    assert.deepEqual(me.held, [ROAST, ROAST, ROAST]);
    me.energy = 20;
    act(w, me, /^eat the roasted meat you carry/);
    assert.ok(me.energy > 60 && !me.seeds.length);
  }
});

test('a hurt grazer runs, and an unhurt one lets itself be touched', () => {
  const { w, me, a } = meet(1);
  assert.match(act(w, me, /^touch the large/), /warm and soft/);
  Object.assign(a, { x: me.x + 1, z: me.z });
  act(w, me, /^strike the large/);
  for (let i = 0; i < 8; i++) w.advance();
  assert.ok(Math.max(Math.abs(a.x - me.x), Math.abs(a.z - me.z)) > 2);
});

test('grazers eat ripe fruit, sown plants included, and leave the harmful ones', () => {
  const { w, me, a } = meet(1);
  const good = w.species.find((s) => s.effect.kind === 'food').id, bad = w.species.find((s) => s.effect.kind === 'poison').id;
  Object.assign(me, { x: me.x - 1 < 0 ? 0 : me.x });
  const crop = (species, dx) => ({ id: 9000 + dx, kind: 'plant', species, x: a.x + dx, z: a.z, ready: 0, since: 0, planter: 0, watchers: [], left: 3 });
  w.things = [crop(good, 1), crop(bad, 0)];
  for (let i = 0; i < 6; i++) { a.hunger = 80; w.advance(); }
  assert.ok(w.things.find((t) => t.species === good)?.left < 3 || !w.things.some((t) => t.species === good));
  assert.equal(w.things.find((t) => t.species === bad).left, 3);
  assert.equal(w.tired.size, 0, 'the ground is not worn out by a beast');
});

test('a creature is told what a beast looks like and does, never what it is', () => {
  const { w, me, a } = meet(3);
  Object.assign(a, { hunger: 90, wait: 1, x: me.x + 4 });
  w.advance();
  const text = new Mind({ model: 'm' }).prompt(w.as(me), w.options(), blank());
  assert.match(text, /- large \w+ beast, coming straight at you, close to the/);
  assert.ok(!/wild|tame|hunter|grazer|prey|predator|danger/i.test(text.replace('wild land', '')));
});

test('a bite reaches memory, so it can be passed on', async () => {
  const mind = { decide: async (w, o) => ({ thought: '', option: o.find((x) => x.type === 'rest') }) };
  const [life] = await generation({ seed: 2, minds: [mind], maxDays: 0.5, hooks: { born: (w) => { w.beasts.list = []; w.beasts.add(w.beasts.kinds[2], { x: w.me.x, z: w.me.z }); w.beasts.list[0].hunger = 99; } } });
  const key = Object.keys(life.felt).find((k) => k.startsWith('meeting the small'));
  assert.equal(life.felt[key].good, -1);
});

test('everything done with beasts has a readable phrase', () => {
  const { w, me, a } = meet(1);
  me.held = [RAW];
  w.fires.push({ x: me.x, z: me.z, by: 0, until: 99 });
  w.beasts.carcasses.push({ id: 5, kind: w.beasts.kinds[2], x: me.x, z: me.z, meat: 1, until: 99 });
  const labels = w.options().map((o) => o.label).filter((l) => /beast|meat/.test(l));
  assert.ok(labels.length >= 5, labels.join());
  for (const l of labels) assert.notEqual(doing(l).toLowerCase(), l);
  const line = (kind, text, detail = '') => news([{ who: 0, kind, text, detail }], 0, ['Ash'])[0];
  assert.deepEqual(line('bitten', `bitten by the ${a.kind.name}`), { text: `Bitten by a ${a.kind.name}`, mood: 'bad', count: 1 });
  assert.equal(line('strike', `strike the ${a.kind.name}`, `The ${a.kind.name} fell and lies still.`).text, `Killed a ${a.kind.name}`);
});

test('a hunter creeps up, rushes, bites, and springs back before it bites again', () => {
  const { w, me, a } = meet(3);
  Object.assign(a, { x: me.x + 7, hunger: 90 });
  const doings = [], bites = [];
  for (let i = 0; i < 40 && bites.length < 2; i++) {
    const before = me.health;
    w.advance();
    doings.push(a.doing);
    if (me.health < before) bites.push(i);
    me.health = 100;
  }
  const order = ['creeping', 'chasing', 'biting', 'circling'].map((d) => doings.indexOf(d));
  assert.ok(order[2] >= 0 && order[3] > order[2] && (order[0] === -1 || order[0] < order[2]), doings.join());
  assert.ok(bites[1] - bites[0] >= 4, `time to answer: ${bites}`);
  assert.ok(me.inbox.some((t) => /rushes at you/.test(t)));
});

test('mushrooms are rare', () => {
  for (let seed = 1; seed <= 10; seed++) { const n = new World(seed).things.filter((t) => t.species === 6).length; assert.ok(n >= 2 && n <= 6, `${n}`); }
});
