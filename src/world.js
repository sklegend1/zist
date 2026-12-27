// The world: terrain, plants, fire, day/night and the creature's body.
// No graphics and no LLM here, so it can run headless and is deterministic per seed.

import { Beasts, COATS as FURS } from './animals.js';
import * as moods from './moods.js';

export const SIZE = 72; // the first island and the height of the map
export const WIDTH = 102; // a second, stranger island lies to the east
export const DAY = 96; // ticks per day; one tick is about 15 minutes
export const MAX_DAYS = 10; // a creature that lives this long dies of old age
const NIGHT_FROM = 0.65;
const HELD_MAX = 6;
const STICKS_MAX = 12;
export const SHELTER_STICKS = 6;
const SHELTER_LASTS = DAY * 3;
const TRIP = 48; // ticks a dream mushroom acts on the mind: half a day
const HEARING = 9; // tiles a voice carries
const SMOKE = 32; // tiles from which a fire's smoke, or its glow at night, can be made out
const FALLOW = DAY * 4; // how long worn-out ground rests
// Tiles around a harvested plant that wear out with it. With 2, a farmer simply sowed a few steps
// away; with 6, three of them walked almost twice as far a day and all still lived to old age.
const FALLOW_REACH = 6;
const STROLL = 12; // tiles covered by one stretch of exploring
export const NAMES = ['Ash', 'Reed', 'Wren', 'Flint']; // each knows only its own
export const SEX = ['female', 'male', 'female', 'male'];
// Things done for no use at all. They pass a little time and please a little.
const IDLE = {
  sky: { label: 'lie back and watch the sky', ticks: 4, day: 'The clouds drift by.', night: 'The stars burn quietly.' },
  hum: { label: 'hum a tune', ticks: 2, day: 'The tune hangs in the air.' },
  pebble: { label: 'play with a pebble', ticks: 2, day: 'The pebble hops and rolls.' },
  dance: { label: 'dance about', ticks: 2, effort: true, day: 'Your feet find a rhythm.' },
};
const TENDER = {
  hug: { label: 'hug', done: 'hugged you', felt: 'You hold', bond: 13 },
  kiss: { label: 'kiss', done: 'kissed you', felt: 'You kiss', bond: 14 },
  lean: { label: 'lean against', done: 'leaned against you', felt: 'You lean against', bond: 9 },
};
const COATS = ['sandy', 'blue', 'pink', 'green'];

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const shuffle = (list, r) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const clamp = (v) => Math.max(0, Math.min(100, v));
export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

const COLORS = ['purple', 'orange', 'blue', 'white', 'pink', 'yellow'];
const SKINS = ['thorny', 'smooth', 'hairy', 'spotted', 'wrinkled', 'glossy'];
const FORMS = ['pod', 'bulb', 'gourd', 'cone', 'bell', 'knot'];
// The two waters are named alike and drawn per world, and no text calls either one water:
// which of them quenches thirst can only be learned by drinking.
const HOLLOWS = ['pale', 'dark', 'grey', 'green'];
export const WATERS = { pool: { water: 60 }, sea: { water: -12, health: -5 } };
// One more kind grows in the shade. It does nothing at all to the body; it raises the temperature of the
// model that thinks for the creature (see heat() in llm.js). Neither the eater nor those who watch
// are ever told: any change in its thoughts must come from the model alone.
const DREAM = { kind: 'dream', energy: 0, water: 0, health: 0, feel: 'It has little taste. You are as hungry as before.' };
// What each species does to the body. Shuffled per world, so looks predict nothing.
const FAR_COLORS = ['silver', 'indigo', 'crimson', 'jade'], FAR_SKINS = ['glassy', 'feathery', 'veined', 'scaly'], FAR_FORMS = ['fan', 'spiral', 'lantern', 'star'];
// What grows only across the bridge is stronger than anything at home, for better and worse.
const FAR_EFFECTS = [
  { kind: 'food', energy: 60, water: 12, health: 0, feel: 'It melts on your tongue. A deep strength fills you.' },
  { kind: 'heal', energy: 6, water: 6, health: 40, feel: 'The ache leaves your body, as if washed away.' },
  { kind: 'warm', energy: 10, water: 0, health: 0, warmth: 70, feel: 'Heat glows inside you and spreads to your fingers.' },
  { kind: 'poison', energy: -10, water: -10, health: -45, feel: 'Your blood turns to ice and your sight goes dark. The pain is terrible.' },
];
const EFFECTS = [
  { kind: 'food', energy: 38, water: 4, health: 0, feel: 'It is rich and filling. Strength spreads through you.' },
  { kind: 'food', energy: 28, water: 6, health: 0, feel: 'It is good. The hunger eases.' },
  { kind: 'juicy', energy: 12, water: 25, health: 0, feel: 'Cool juice fills your mouth. Your thirst eases.' },
  { kind: 'empty', energy: 0, water: 0, health: 0, feel: 'It is dry and tasteless. You are as hungry as before.' },
  { kind: 'poison', energy: -5, water: -10, health: -22, feel: 'Your belly cramps and you retch. It hurts badly.' },
  { kind: 'poison', energy: -5, water: -5, health: -38, feel: 'Your throat burns and your limbs shake. The pain is terrible.' },
];

// Meat comes from beasts. It has no seed.
const MEATS = [
  { name: 'raw meat', color: 'raw', effect: { kind: 'meat', energy: 26, water: 0, health: 0, feel: 'It is tough and tastes of blood. The hunger eases.' } },
  { name: 'roasted meat', color: 'roast', effect: { kind: 'meat', energy: 48, water: 0, health: 4, feel: 'Fat runs down your chin. Strength spreads through you.' } },
];
export const RAW = 11, ROAST = 12;

// Kinds of ground. Woods break the wind, bare heights are the coldest at night, bogs tire the legs
// but anything sown there grows fast. None of this is told; it is only felt.
const GROUND = new Set(['grass', 'wood', 'heath', 'marsh', 'rock', 'sand', 'moss', 'dust', 'bridge']);
const SOIL = new Set(['grass', 'wood', 'heath', 'marsh', 'moss']);
const MID = SIZE / 2;
export const EAST = { x: SIZE + 13, z: MID, r: 14 }; // the second island
function makeTerrain(r, r2, r3) {
  const waves = Array.from({ length: 5 }, () => ({ a: r() * 6.28, f: 0.15 + r() * 0.3, p: r() * 6.28 }));
  const c = (SIZE - 1) / 2;
  const odd = Array.from({ length: 4 }, () => ({ a: r2() * 6.28, f: 0.25 + r2() * 0.35, p: r2() * 6.28 }));
  // Broad, slow waves decide where it is wet or dry and where woods stand; two hills rise off centre.
  const slow = () => { const w = Array.from({ length: 4 }, () => ({ a: r3() * 6.28, f: 0.1 + r3() * 0.13, p: r3() * 6.28 })); return (x, z) => w.reduce((n, k) => n + Math.sin((x * Math.cos(k.a) + z * Math.sin(k.a)) * k.f + k.p), 0) / 2; };
  const wet = slow(), woody = slow(), turn = r3() * 6.28;
  const hills = [0, 1].map((k) => ({ x: c + Math.cos(turn + k * 2.6) * SIZE * 0.2, z: c + Math.sin(turn + k * 2.6) * SIZE * 0.2, r: 5.5 + r3() * 2, up: 0.8 + r3() * 0.35 }));
  const rise = (x, z) => hills.reduce((n, k) => n + k.up * Math.exp(-((x - k.x) ** 2 + (z - k.z) ** 2) / (k.r * k.r)), 0);
  const h = [];
  for (let z = 0; z < SIZE; z++) {
    h.push([]);
    for (let x = 0; x < WIDTH; x++) {
      const d = Math.hypot(x - c, z - c) / c;
      let n = 0;
      for (const w of waves) n += Math.sin((x * Math.cos(w.a) + z * Math.sin(w.a)) * w.f + w.p);
      h[z][x] = 1 - d * 1.25 + n * 0.08 + (x < SIZE ? rise(x, z) * Math.max(0, 1 - d * 1.1) * 1.4 : 0);
      if (x < SIZE) continue;
      // East of the first island: a strait, then the other one.
      let m = 0;
      for (const w of odd) m += Math.sin((x * Math.cos(w.a) + z * Math.sin(w.a)) * w.f + w.p);
      h[z][x] = x < SIZE + 3 ? Math.min(h[z][x], -0.12) : Math.max(-0.6, 1 - Math.hypot(x - EAST.x, z - EAST.z) / EAST.r * 1.2 + m * 0.07);
    }
  }
  const tiles = h.map((row) => row.map((v, x) => (v < 0.05 ? 'sea' : v < 0.17 ? (x < SIZE ? 'sand' : 'dust') : x >= SIZE ? 'moss' : 'grass')));
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (tiles[z][x] === 'grass')
    tiles[z][x] = rise(x, z) > 0.42 ? 'rock' : wet(x, z) > 0.62 && h[z][x] < 0.9 ? 'marsh' : wet(x, z) < -0.6 ? 'heath' : woody(x, z) > 0.45 ? 'wood' : 'grass';
  const inland = [];
  for (let z = 3; z < SIZE - 3; z++) for (let x = 3; x < SIZE - 3; x++) if (h[z][x] > 0.35 && tiles[z][x] !== 'rock') inland.push({ x, z });
  const pools = [];
  for (const p of shuffle(inland, r)) {
    if (pools.some((q) => dist(p, q) < 11)) continue;
    pools.push(p);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++)
      if (Math.abs(dx) + Math.abs(dz) < 2 || r() < 0.5) tiles[p.z + dz][p.x + dx] = 'pool';
    if (pools.length === 6) break;
  }
  // One spring on the other island, near its middle.
  const spring = shuffle([[-4, -3], [4, 3], [-3, 4], [3, -4]], r2)[0];
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) tiles[EAST.z + spring[1] + dz][EAST.x + spring[0] + dx] = 'pool';
  return { h, tiles, bridge: span(tiles) };
}

// A bridge one tile wide, laid where the strait between the two islands is narrowest.
function span(tiles) {
  const part = (x0, z0) => { // all ground joined to a starting tile
    const seen = new Set([`${x0},${z0}`]), queue = [[x0, z0]];
    for (const [x, z] of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${x + dx},${z + dz}`;
      if (!seen.has(k) && tiles[z + dz]?.[x + dx] && tiles[z + dz][x + dx] !== 'sea') { seen.add(k); queue.push([x + dx, z + dz]); }
    }
    return seen;
  };
  // The largest piece of ground on each side of the strait.
  const largest = (from, to) => {
    let most = new Set();
    const done = new Set();
    for (let z = 0; z < SIZE; z++) for (let x = from; x < to; x++) {
      if (done.has(`${x},${z}`) || !GROUND.has(tiles[z][x])) continue;
      const piece = part(x, z);
      for (const k of piece) done.add(k);
      if (piece.size > most.size) most = piece;
    }
    return most;
  };
  const west = largest(0, SIZE), east = largest(SIZE, WIDTH);
  let best = null;
  // Over open water if possible; an islet in the way is simply walked across.
  for (const open of [true, false]) for (let z = 5; z < SIZE - 5 && (open || !best); z++) {
    let a = -1, b = -1;
    for (let x = 0; x < SIZE; x++) if (west.has(`${x},${z}`)) a = x;
    for (let x = WIDTH - 1; x >= SIZE; x--) if (east.has(`${x},${z}`)) b = x;
    if (a < 0 || b <= a || (open && tiles[z].slice(a + 1, b).some((t) => t !== 'sea'))) continue;
    if (!best || b - a < best.b - best.a) best = { a, b, z };
  }
  for (let x = best.a + 1; x < best.b; x++) if (tiles[best.z][x] === 'sea') tiles[best.z][x] = 'bridge';
  return best;
}

export class World {
  constructor(seed = 1, life = 0, maxDays = MAX_DAYS, count = 1, luck, sexes = SEX, names = NAMES) {
    this.maxDays = maxDays;
    this.seed = seed;
    const r = rng(seed * 7919 + 13); // the place: identical for every generation
    const r2 = rng(seed * 9973 + 77); // the other island has its own draw, so the first stays as it was
    Object.assign(this, makeTerrain(r, r2, rng(seed * 8513 + 41)));
    const [colors, skins, forms, effects] = [COLORS, SKINS, FORMS, EFFECTS].map((l) => shuffle(l, r));
    this.species = effects.map((e, i) => ({ id: i, name: `${skins[i]} ${colors[i]} ${forms[i]}`, color: colors[i], form: forms[i], effect: e }));
    const [cap, tone] = [shuffle(['ridged', 'speckled', 'waxy'], r)[0], shuffle(['red', 'violet', 'teal'], r)[0]];
    this.species.push({ id: 6, name: `${cap} ${tone} bud`, color: tone, form: 'bud', effect: DREAM });
    const [farColors, farSkins, farForms, farEffects] = [FAR_COLORS, FAR_SKINS, FAR_FORMS, FAR_EFFECTS].map((l) => shuffle(l, r2));
    farEffects.forEach((e, i) => this.species.push({ id: 7 + i, name: `${farSkins[i]} ${farColors[i]} ${farForms[i]}`, color: farColors[i], form: farForms[i], effect: e, far: true }));
    for (const m of MEATS) this.species.push({ id: this.species.length, form: 'meat', ...m });
    const land = [];
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (SOIL.has(this.tiles[z][x])) land.push({ x, z });
    const spots = shuffle(land, r);
    this.things = [];
    let id = 0;
    // Plants stand alone and far apart, each kind spread over the whole island.
    for (let i = 0; i < 66; i++) {
      const kind = i % 6, plants = this.things.filter((t) => t.kind === 'plant');
      const roomyFor = (own, any) => spots.findIndex((p) => plants.every((t) => dist(t, p) >= (t.species === kind ? own : any)));
      const at = [roomyFor(9, 3), roomyFor(6, 2), 0].find((k) => k >= 0);
      this.things.push({ id: id++, kind: 'plant', species: kind, ...spots.splice(at, 1)[0], ready: 0 });
    }
    // Trees stand close in the woods and here and there elsewhere, hardly any on the dry heath.
    let wooded = Math.min(95, spots.filter((p) => this.tiles[p.z][p.x] === 'wood').length * 0.24), lone = 62;
    for (let i = spots.length - 1; i >= 0 && (wooded > 0 || lone > 0); i--) {
      const t = this.tiles[spots[i].z][spots[i].x];
      if (t === 'wood' ? wooded-- <= 0 : (t === 'heath' && r() < 0.8) || lone-- <= 0) continue;
      this.things.push({ id: id++, kind: 'tree', ...spots.splice(i, 1)[0], ready: 0 });
    }
    // Mushrooms grow beside trees.
    const trees = this.things.filter((t) => t.kind === 'tree');
    for (let i = spots.length - 1, n = 0; i >= 0 && n < 4; i--)
      if (trees.some((t) => dist(t, spots[i]) === 1)) { this.things.push({ id: id++, kind: 'plant', species: 6, ...spots.splice(i, 1)[0], ready: 0 }); n++; }
    this.settleEast(r2, id);
    const [fresh, salt] = shuffle(HOLLOWS, rng(seed * 6151 + 3)); // a draw of its own, so the plants stay as they were
    this.hollows = { pool: `${fresh} hollow`, sea: `${salt} hollow` };
    this.fires = [];
    this.shelters = []; // { x, z, by, until }
    this.tired = new Map(); // "x,z" -> tick at which that ground can be planted again
    this.nextId = Math.max(...this.things.map((t) => t.id)) + 1;
    // The edges the two lands show each other over the strait.
    this.shores = { west: [], east: [] };
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < WIDTH; x++) if (GROUND.has(this.tiles[z][x]) && this.tiles[z][x] !== 'bridge' && [this.tiles[z][x - 1], this.tiles[z][x + 1]].includes('sea')) this.shores[x < SIZE ? 'west' : 'east'].push({ x, z });

    const birth = rng(luck ?? seed * 104729 + life * 31 + 7); // the birthplaces, not the land, depend on luck
    this.blocked = new Set(this.things.map((t) => `${t.x},${t.z}`));
    const roomy = this.mainland();
    // A fair start for everyone: fresh water is a short walk away and nearer than the sea.
    const water = { pool: [], sea: [] };
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < WIDTH; x++) water[this.tiles[z][x]]?.push({ x, z });
    const nearest = (p, kind) => Math.min(...water[kind].map((t) => dist(p, t)));
    const all = shuffle(spots.filter((p) => roomy.has(p.z * WIDTH + p.x)), birth);
    const meals = this.things.filter((t) => this.species[t.species]?.effect.kind === 'food');
    const fair = all.filter((p) => { const d = nearest(p, 'pool'); return d >= 4 && d <= 9 && nearest(p, 'sea') > d && meals.some((t) => dist(t, p) <= 12); });
    const homes = [];
    // Born out of sight and earshot of each other, but within a walk. Whether they meet is up to them.
    // Some first places leave no room for the rest, so several are tried; a cramped land relaxes the rules.
    for (const [from, apart, within] of [[fair, 10, 18], [fair, 10, 40], [all, 10, 40], [all, 4, 60]]) {
      for (const first of from.slice(0, 60)) {
        homes.splice(0, homes.length, first);
        for (const p of from) if (homes.length < count && dist(p, first) <= within && homes.every((h) => dist(p, h) >= apart)) homes.push(p);
        if (homes.length === count) break;
      }
      if (homes.length === count) break;
    }
    homes.splice(0, homes.length, ...shuffle(homes, birth)); // who gets which place is also a draw
    this.tick = 0;
    this.beings = Array.from({ length: count }, (_, i) => ({
      i, name: names[i] || NAMES[i], knows: [], renamed: [], sex: sexes[i] || SEX[i], turns: 0, at: null, using: null, x: homes[i].x, z: homes[i].z, energy: 75, water: 75, warmth: 100, health: 100,
      ...moods.newMoods(), novel: new Set(), lastTalk: -99,
      visited: {}, fresh: 0, finds: 0, // parts of the land walked, when something last felt new, and how often
      held: [], seeds: [], sticks: 0, doing: 'waking', dead: null, startled: false, struck: false, trip: 0, voice: null, lastCall: -99,
      known: {}, // places remembered by the body: label -> position
      hurt: {}, // damage by cause
      sights: [], // what it saw others go through, waiting to be remembered
      inbox: [], // things others did or said, waiting to be noticed
      lessons: [], // what beasts did to it, waiting to be remembered
    }));
    this.duets = []; // things two bodies do together in this tick, so a viewer can move both at once
    this.happened = []; // things done to creatures by beasts, for whoever keeps the record
    this.beasts = new Beasts(this, shuffle(FURS, rng(seed * 5381 + 9)), rng((luck ?? seed * 7 + life) + 271));
    // "me" is whichever creature is sensing or acting right now.
    for (const b of this.beings) this.as(b).look();
    this.as(this.beings[0]);
  }

  // The other island: standing stones, its own four plants, odd trees and a few buds.
  settleEast(r, id) {
    const { a, b, z } = this.bridge;
    // Both ends of the bridge stay clear.
    this.things = this.things.filter((t) => Math.abs(t.x - a) > 1 || Math.abs(t.z - z) > 1);
    const spots = [];
    for (let sz = 0; sz < SIZE; sz++) for (let x = SIZE; x < WIDTH; x++) if (this.tiles[sz][x] === 'moss' && (Math.abs(x - b) > 2 || Math.abs(sz - z) > 2)) spots.push({ x, z: sz });
    const take = (p) => { const i = spots.findIndex((s) => s.x === p.x && s.z === p.z); return i < 0 ? null : spots.splice(i, 1)[0]; };
    for (const [dx, dz] of [[2, 0], [1, 2], [-1, 2], [-2, 0], [-1, -2], [1, -2]]) { const at = take({ x: EAST.x + dx, z: EAST.z + dz }); if (at) this.things.push({ id: id++, kind: 'stone', ...at, ready: 0 }); }
    spots.splice(0, spots.length, ...shuffle(spots, r));
    for (let i = 0; i < 16; i++) {
      const kind = 7 + i % 4, plants = this.things.filter((t) => t.kind === 'plant');
      const fit = (own, any) => spots.findIndex((p) => plants.every((t) => dist(t, p) >= (t.species === kind ? own : any)));
      const at = [fit(7, 3), fit(4, 2), 0].find((k) => k >= 0);
      this.things.push({ id: id++, kind: 'plant', species: kind, ...spots.splice(at, 1)[0], ready: 0 });
    }
    for (let i = 0; i < 24 && spots.length > 30; i++) this.things.push({ id: id++, kind: 'tree', far: true, ...spots.pop(), ready: 0 });
    for (let i = 0; i < 2 && spots.length; i++) this.things.push({ id: id++, kind: 'plant', species: 6, ...spots.pop(), ready: 0 });
  }

  as(being) { this.me = being; return this; }
  get known() { return this.me.known; }
  get dead() { return this.beings.every((b) => b.dead); }
  // What creatures call one another here. Nobody is told a name: it can only be heard from its owner.
  // With more than two around, their colour tells them apart.
  // Someone who heard the name from its owner uses it from then on.
  noun(b) { return `the ${this.beings.length > 2 ? COATS[b.i] : 'other'} creature`; }
  kin(b, viewer = this.me) { return viewer.knows.includes(b.i) ? b.name : this.noun(b); }
  Kin(b, viewer = this.me) { const k = this.kin(b, viewer); return k[0].toUpperCase() + k.slice(1); }
  // For the people watching: the same text with names, as told by creature `me`.
  named(text, me) {
    text = text.replaceAll(this.hollows.pool, 'still pool').replaceAll(this.hollows.sea, 'endless water');
    for (const b of this.beings) if (b !== me) {
      const n = this.noun(b).slice(4);
      text = text.replaceAll(`dead ${n}`, `body of ${b.name}`).replace(new RegExp(`\\b[Tt]he ${n}`, 'g'), b.name);
    }
    return text;
  }
  sight() { return this.night ? 4 : 8; }
  sees(a, b) { return dist(a, b) <= this.sight(); }
  // Those who watched something being made know whose it is. To anyone else it is simply there.
  watchers(b) { return this.beings.filter((o) => o !== b && !o.dead && this.sees(o, b)).map((o) => o.i); }
  others() { return this.beings.filter((b) => b !== this.me); }

  // Something happened to a creature because of another one.
  // Voices and gifts only break off resting and wandering. Force breaks off anything.
  tell(being, text, startle = true, force = false) {
    if (being.dead) return;
    if (force) being.struck = true;
    being.inbox.push(text);
    if (startle) being.startled = true;
  }

  // Whoever is in sight sees the outside of an experience, never the feeling itself.
  // "{who}" stands for the actor, as each onlooker would call it.
  witness(actor, key, text) {
    for (const b of this.beings) if (b !== actor && !b.dead && this.sees(b, actor)) b.sights.push({ key: key.replace('{who}', this.kin(actor, b)), felt: text.replace('{who}', this.Kin(actor, b)), from: this.kin(actor, b) });
  }

  // Joys and hurts, from -1 to 1; what they do depends on what was expected (see moods.js).
  reward(b, key, value) { if (!b.dead) moods.reward(b, key, value, this.tick); }
  surprise(amount) {
    const { me } = this;
    moods.surprise(me, amount);
    me.fresh = this.tick;
    me.finds++;
  }
  // The land is remembered in patches of 8 by 8 tiles. A patch never walked before is a surprise,
  // and so, a little, is one not walked for a day and a half.
  tread() {
    const { me } = this, patch = `${me.x >> 3},${me.z >> 3}`, last = me.visited[patch];
    if (this.tick > 1 && last === undefined) this.surprise(12);
    else if (last !== undefined && this.tick - last > DAY * 1.5) this.surprise(6);
    me.visited[patch] = this.tick;
  }
  // Speech reaches everyone near enough. A voice interrupts, but not constantly.
  say(from, words) {
    const heard = this.beings.filter((b) => b !== from && !b.dead && dist(b, from) <= HEARING);
    for (const b of heard) {
      const interrupt = this.tick - b.lastCall >= 6;
      if (interrupt) b.lastCall = this.tick;
      for (const x of [from, b]) if (this.tick - x.lastTalk >= 6) {
        x.lastTalk = this.tick;
        const o = x === b ? from : b;
        moods.pulse(x, 3 + 4 * Math.max(0, moods.bondWith(x, o.i)));
        moods.grow(x, o.i, 0.012);
      }
      b.voice = this.sees(b, from) ? this.kin(from, b) : 'a voice from out of sight';
      this.tell(b, `${b.voice[0].toUpperCase()}${b.voice.slice(1)} said: "${words}"`, interrupt);
      if (this.sees(b, from) && !b.knows.includes(from.i) && new RegExp(`\\b${from.name}\\b`).test(words)) {
        b.renamed.push([this.noun(from), from.name]);
        b.knows.push(from.i);
      }
    }
    return heard.map((b) => b.name);
  }

  get light() { return this.tick % DAY / DAY; }
  get night() { return this.light >= NIGHT_FROM; }
  get day() { return Math.floor(this.tick / DAY) + 1; }

  walkable(x, z) {
    const t = this.tiles[z]?.[x];
    return GROUND.has(t) && !this.blocked.has(`${x},${z}`);
  }

  // Breadth-first search. Stops beside the goal, or returns every tile within reach when no goal is given.
  search(from, goal) {
    const key = (p) => p.z * WIDTH + p.x;
    const prev = new Map([[key(from), null]]);
    const queue = [from];
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      if (goal && dist(p, goal) <= 1) {
        const path = [];
        for (let q = p; q; q = prev.get(key(q))) path.unshift(q);
        return path.slice(1);
      }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const n = { x: p.x + dx, z: p.z + dz };
        if (!this.walkable(n.x, n.z) || prev.has(key(n))) continue;
        prev.set(key(n), p);
        queue.push(n);
      }
    }
    return goal ? null : new Set(prev.keys());
  }
  // The largest stretch of ground that can be walked without a break.
  mainland() {
    const seen = new Set();
    let best = new Set();
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < WIDTH; x++) {
      if (seen.has(z * WIDTH + x) || !this.walkable(x, z)) continue;
      const part = this.search({ x, z }, null);
      for (const k of part) seen.add(k);
      if (part.size > best.size) best = part;
    }
    return best;
  }

  // Everything within sight, nearest first, one entry per kind.
  look() {
    const me = this.me;
    const range = this.sight();
    const seen = {};
    const add = (label, p, extra) => {
      const d = dist(me, p);
      if (d <= range && (!seen[label] || d < seen[label].d)) seen[label] = { label, x: p.x, z: p.z, d, ...extra };
    };
    for (let z = me.z - range; z <= me.z + range; z++) for (let x = me.x - range; x <= me.x + range; x++) {
      const t = this.tiles[z]?.[x];
      if (t === 'pool') add(this.hollows.pool, { x, z }, { kind: 'pool' });
      if (t === 'bridge') add('narrow bridge', { x, z }, { kind: 'bridge' });
      if (t === 'sea') add(this.hollows.sea, { x, z }, { kind: 'sea' });
    }
    for (const t of this.things) {
      const growing = t.ready > this.tick;
      if (t.planter === undefined && growing) continue;
      if (t.kind === 'stone') { add('ring of tall stones', t, { kind: 'stone' }); continue; }
      if (t.kind === 'tree') { add(t.far ? 'twisted tree with loose sticks' : 'tree with loose sticks', t, { kind: 'tree', thing: t }); continue; }
      const { name } = this.species[t.species];
      const whose = t.planter === undefined ? '' : t.planter === me.i ? ' you planted' : t.watchers.includes(me.i) ? ` ${this.kin(this.beings[t.planter])} planted` : '';
      add(`${growing ? 'unripe ' : ''}${name}${whose}`, t, { kind: growing ? 'sprout' : 'plant', thing: t, about: `eating the ${name}` });
    }
    // Across the strait the other land shows as mere shapes, or lights at night. No name, no reason.
    const over = me.x < SIZE ? 'east' : 'west', edge = Object.values(seen).some((s) => s.kind === 'sea');
    if (edge) {
      let far = null;
      for (const p of this.shores[over]) { const d = dist(me, p); if (d > range && d <= 24 && (!far || d < far.d)) far = { ...p, d }; }
      const label = this.night ? (over === 'east' ? 'pale lights in the distance' : null) : over === 'east' ? 'dark shapes in the distance' : 'green shapes in the distance';
      if (far && label) seen[label] = { label, ...far, kind: 'sign', about: 'shapes' };
    }
    for (const a of this.beasts.list) add(a.kind.name, a, { kind: 'beast', beast: a, about: `meeting the ${a.kind.name}` });
    for (const c of this.beasts.carcasses) add(`dead ${c.kind.name}`, c, { kind: 'carcass', carcass: c, about: 'dead beast' });
    for (const s of this.shelters) add(s.by === me.i ? 'shelter you built' : s.watchers.includes(me.i) ? `shelter ${this.kin(this.beings[s.by])} built` : 'shelter', s, { kind: 'shelter', shelter: s });
    for (const b of this.others()) add(!b.dead ? this.kin(b) : me.knows.includes(b.i) ? `body of ${b.name}` : `dead ${this.noun(b).slice(4)}`, b, { kind: b.dead ? 'body' : 'being', being: b });
    for (const f of this.fires) {
      add('fire', f, { kind: 'fire', fire: f });
      // Someone else's fire shows from afar. What it means is for the mind to guess.
      const d = dist(me, f);
      if (f.by !== me.i && d > range && d <= SMOKE) {
        const label = this.night ? 'faint glow' : 'thin smoke';
        if (!seen[label] || d < seen[label].d) seen[label] = { label, x: f.x, z: f.z, d, kind: 'sign' };
      }
    }
    for (const s of Object.values(seen)) {
      const what = s.about || s.kind;
      if (me.novel.has(what)) continue;
      me.novel.add(what);
      if (this.tick > 0) this.surprise(7); // something never seen before
    }
    for (const s of Object.values(seen)) if (!['being', 'sign', 'beast'].includes(s.kind)) this.known[s.label] = { x: s.x, z: s.z, kind: s.kind, about: s.about };
    // A remembered place that is in plain view but no longer has the thing is forgotten.
    for (const [label, k] of Object.entries(this.known)) if (!seen[label] && dist(me, k) <= range) delete this.known[label];
    return Object.values(seen).sort((a, b) => a.d - b.d);
  }

  where(p) {
    const dx = p.x - this.me.x, dz = p.z - this.me.z;
    const d = dist(this.me, p);
    if (d <= 1) return 'beside you';
    const ns = Math.abs(dz) * 2 >= Math.abs(dx) ? (dz < 0 ? 'north' : 'south') : '';
    const ew = Math.abs(dx) * 2 >= Math.abs(dz) ? (dx < 0 ? 'west' : 'east') : '';
    return `${d <= 4 ? 'close' : d <= 9 ? 'some way off' : 'far off'} to the ${ns}${ew}`;
  }

  inShelter() { return this.shelters.find((s) => dist(s, this.me) <= 1); }
  // How strongly the mushroom acts right now, 0 to 1. It fades over the last stretch.
  haze(b = this.me) { return Math.max(0, Math.min(1, (b.trip - this.tick) / (TRIP * 0.6))); }

  nearFire() { return this.fires.some((f) => dist(f, this.me) <= 2); }

  // A free patch of grass beside the creature, if any.
  soil(fertile = false) {
    for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) {
      const x = this.me.x + dx, z = this.me.z + dz;
      if (SOIL.has(this.tiles[z]?.[x]) && !this.things.some((t) => t.x === x && t.z === z) && !this.shelters.some((s) => s.x === x && s.z === z) && !(fertile && this.isTired(x, z))) return { x, z };
    }
    return null;
  }

  // Everything the body can do right now. The mind picks one label.
  options() {
    const { me } = this;
    const out = [];
    const add = (label, type, arg, key) => { if (!out.some((o) => o.label === label)) out.push({ label, type, arg, key }); };
    // The experience each option touches, so memory can surface beside it.
    const about = (s) => ({ plant: s.about, pool: `drinking from the ${this.hollows.pool}`, sea: `drinking from the ${this.hollows.sea}`, fire: 'making a fire', shelter: 'resting in a shelter', beast: s.about })[s.kind];
    const seen = this.look();
    for (const s of seen) {
      const near = s.d <= 1;
      if (near && s.kind === 'bridge') {
        const { a, b, z } = this.bridge;
        add('cross the narrow bridge', 'go', { x: me.x - a > b - me.x ? a : b, z, cross: true }, 'crossing the narrow bridge');
      }
      if (!near) { add(s.kind === 'being' ? `walk up to ${s.label}` : s.kind === 'beast' ? `walk up to the ${s.label}` : `go to the ${s.label}`, 'go', s, about(s)); continue; }
      if (s.kind === 'plant') {
        add(`eat the ${s.label}`, 'eat', { thing: s.thing }, about(s));
        if (me.held.length < HELD_MAX) add(`pick the ${s.label} and carry it`, 'pick', { thing: s.thing }, about(s));
      }
      if (s.kind === 'pool') add(`drink from the ${this.hollows.pool}`, 'drink', 'pool', about(s));
      if (s.kind === 'sea') add(`drink from the ${this.hollows.sea}`, 'drink', 'sea', about(s));
      if (s.kind === 'tree' && me.sticks < STICKS_MAX) add('gather sticks from the tree', 'gather', { thing: s.thing });
      if (s.kind === 'sprout') add(`tend the ${s.label}`, 'tend', { thing: s.thing });
      if (s.kind === 'being') {
        const o = s.being;
        if (o.held.length < HELD_MAX) for (const sp of new Set(me.held)) add(`give a ${this.species[sp].name} to ${this.kin(o)}`, 'give', { to: o, held: sp });
        if (me.sticks) add(`give a stick to ${this.kin(o)}`, 'give', { to: o });
        if (o.held.length && me.held.length < HELD_MAX) add(`snatch food from ${this.kin(o)}`, 'snatch', { from: o });
        add(`strike ${this.kin(o)}`, 'strike', { at: o });
        for (const [type, t] of Object.entries(TENDER)) add(`${t.label} ${this.kin(o)}`, type, { to: o });
      }
      if (s.kind === 'beast') {
        add(`strike the ${s.label}`, 'strike', { at: s.beast }, about(s));
        add(`touch the ${s.label}`, 'touch', { to: s.beast }, about(s));
      }
      if (s.kind === 'carcass' && me.held.length < HELD_MAX) add(`take meat from the ${s.label}`, 'butcher', { from: s.carcass });
      if (s.kind === 'fire' && me.held.includes(RAW)) add('hold the raw meat over the fire', 'roast', { fire: s.fire, held: RAW }, 'holding meat over a fire');
      if (s.kind === 'body' && (s.being.held.length || s.being.seeds.length || s.being.sticks)) add(`search the ${s.label}`, 'loot', { from: s.being });
      if (s.kind === 'shelter' && me.sticks >= 2) add(`mend the ${s.label}`, 'mend', { shelter: s.shelter }, about(s));
      if (s.kind === 'fire' && me.sticks > 0) add('put a stick on the fire', 'feed', { fire: s.fire });
    }
    for (const sp of new Set(me.held)) add(`eat the ${this.species[sp].name} you carry`, 'eat', { held: sp }, `eating the ${this.species[sp].name}`);
    if (this.soil(true)) for (const sp of new Set(me.seeds)) add(`plant a seed of the ${this.species[sp].name} here`, 'plant', { seed: sp }, 'planting seeds');
    if (me.sticks >= 3 && !this.nearFire()) add('make a fire with three sticks', 'fire', null, 'making a fire');
    for (const [label, k] of Object.entries(this.known))
      if (!seen.some((s) => s.label === label)) add(`go back to the ${label}`, 'go', k, about(k));
    if (me.sticks >= SHELTER_STICKS && !this.inShelter() && this.soil()) add('build a shelter with six sticks', 'shelter', null, 'resting in a shelter');
    if (this.inShelter()) add('rest in the shelter', 'rest', null, 'resting in a shelter');
    else add('rest here', 'rest');
    for (const [type, t] of Object.entries(IDLE)) add(t.label, type);
    for (const [name, dx, dz] of [['north', 0, -1], ['east', 1, 0], ['south', 0, 1], ['west', -1, 0]])
      if (this.walkable(me.x + dx, me.z + dz)) add(`explore to the ${name}`, 'explore', { dx, dz }, 'exploring');
    return out;
  }

  // One tick for the shared world. Each living body then passes the same tick on its own.
  // `from` does something to `to`; either may be a creature or a beast.
  duet(kind, from, to, item = null) {
    const ref = (o) => (o.kind ? { beast: o.id } : { being: o.i });
    this.duets.push({ kind, from: ref(from), to: ref(to), item, tick: this.tick });
  }
  advance() {
    this.duets = this.duets.filter((d) => d.tick === this.tick);
    this.tick++;
    this.fires = this.fires.filter((f) => f.until > this.tick);
    this.shelters = this.shelters.filter((s) => s.until > this.tick);
    this.beasts.tick();
    if (this.tick % 24 === 0) for (const [k, until] of this.tired) if (until <= this.tick) this.tired.delete(k);
    if (this.tick >= DAY * this.maxDays) for (const b of this.beings) b.dead ||= this.maxDays < MAX_DAYS ? 'survived the test' : 'old age';
  }
  pass(effort) {
    const { me } = this;
    const drive = me.dopamine > 70 ? 0.85 : me.dopamine < 20 ? 1.15 : 1; // eager limbs tire less, listless ones more
    me.energy = clamp(me.energy - (effort ? 0.75 * drive : 0.45));
    me.water = clamp(me.water - (effort ? 1.1 : 0.7));
    const ground = this.tiles[me.z][me.x];
    if (effort && ground === 'marsh') me.energy = clamp(me.energy - 0.2);
    const chill = (me.oxytocin > 50 ? 2.6 : 3.2) + (ground === 'rock' ? 0.6 : ground === 'wood' ? -0.6 : 0);
    const warm = this.nearFire(), housed = this.inShelter();
    me.warmth = clamp(me.warmth + (warm ? 5 : this.night ? (housed ? 0.5 : -chill) : 3));
    const hits = [['hunger', me.energy, 0.9], ['thirst', me.water, 1.3], ['cold', me.warmth, 1.6]].filter((h) => h[1] <= 0);
    for (const [cause, , amount] of hits) this.damage(cause, amount);
    if (!hits.length && me.energy > 25 && me.water > 25 && me.warmth > 25) me.health = clamp(me.health + (effort ? 0.15 : housed ? 0.9 : 0.5) * (me.oxytocin > 50 ? 1.5 : 1) * (me.dopamine < 20 ? 0.6 : 1));
    this.tread();
    moods.pass(me, this.tick, this.others().filter((b) => !b.dead && dist(b, me) <= 3).map((b) => b.i), !effort);
  }
  damage(cause, amount, who = this.me) {
    who.hurt[cause] = (who.hurt[cause] || 0) + amount;
    who.health = clamp(who.health - amount);
    if (who.health <= 0 && !who.dead) {
      who.dead = cause;
      const sign = { thirst: 'with cracked, dry lips', hunger: 'thin from hunger', cold: 'stiff from the cold', poison: 'clutching a cramped belly', 'bad water': 'gagging, with cracked, dry lips' }[cause] || (cause.startsWith('mauled') ? 'torn by teeth' : 'struck down');
      for (const b of this.beings) if (b !== who && dist(b, who) <= HEARING) this.tell(b, this.sees(b, who) ? `${this.Kin(who, b)} died, ${sign}.` : 'You heard a last cry from out of sight.');
      for (const b of this.beings) if (b !== who && !b.dead && this.sees(b, who)) {
        const bond = Math.max(0, moods.bondWith(b, who.i));
        moods.pulse(b, -8 - 25 * bond);
        this.reward(b, 'death', -0.3 - 0.7 * bond);
      }
      this.witness(who, 'how {who} died', `{who} died, ${sign}.`);
    }
  }

  looks(b) { return b.health < 25 ? 'close to death' : b.health < 55 ? 'hurt and weak' : b.energy < 25 ? 'thin and hungry' : 'healthy'; }

  // A planted crop gives three fruits per ripening; a wild plant gives one and recovers slowly.
  harvest(t, trampled = false) {
    if (t.planter === undefined) { // wild plants need days, so staying put runs out
      t.ready = this.tick + 170 * (this.beings.length > 1 ? 1.5 : 1);
      return '';
    }
    if (--t.left > 0) return '';
    // The last fruit of a planted one takes the strength of the ground with it.
    t.ready = Infinity;
    this.things = this.things.filter((x) => x !== t);
    if (trampled) return ''; // eaten by a beast: the ground itself is not worn out
    for (let z = t.z - FALLOW_REACH; z <= t.z + FALLOW_REACH; z++) for (let x = t.x - FALLOW_REACH; x <= t.x + FALLOW_REACH; x++) if (SOIL.has(this.tiles[z]?.[x])) this.tired.set(`${x},${z}`, this.tick + FALLOW);
    return ' The plant withered, and the ground around it turned grey and hard.';
  }
  isTired(x, z) { return (this.tired.get(`${x},${z}`) ?? 0) > this.tick; }

  // Teeth. The pain breaks off anything, and the kind of beast is remembered for good.
  bitten(b, a) {
    const { name, bite } = a.kind;
    this.tell(b, `The ${name} bit you! It hurts.`, true, true);
    this.reward(b, 'harm', -0.45);
    b.lessons.push({ key: `meeting the ${name}`, felt: 'It bit you. It hurt badly.', shown: `was bitten by the ${name}`, good: -1 });
    this.happened.push({ who: b.i, kind: 'bitten', text: `bitten by the ${name}` });
    this.damage(`mauled by the ${name}`, bite, b);
  }

  // Bands let the body interrupt a long action when something becomes urgent.
  alarm() {
    const m = this.me;
    return [m.energy, m.water, m.warmth, m.health].map((v) => (v <= 0 ? 3 : v < 25 ? 2 : 0));
  }

  // Runs one chosen action, yielding once per tick so a viewer can animate it.
  // Returns { text, lesson? }: what it felt like, and what is worth remembering.
  *act(option) {
    const { me } = this;
    const { type, arg } = option;
    me.doing = type;
    // For the picture only: what is in hand, where it looks, and that something new began.
    me.turns++;
    me.using = arg?.thing?.species ?? arg?.held ?? arg?.seed ?? null;
    const spot = arg?.thing || arg?.at || arg?.to || arg?.from || arg?.fire || arg?.shelter || (type === 'drink' ? this.look().find((s) => s.kind === arg) : type === 'plant' ? this.soil(true) : type === 'shelter' ? this.soil() : null);
    me.at = spot ? [spot.x, spot.z] : null;
    const before = this.alarm();
    const wait = function* (n, effort) {
      for (let i = 0; i < n && !me.dead; i++) { this.pass(effort); yield; }
    }.bind(this);
    const urgent = () => me.startled || me.struck || this.alarm().some((v, i) => v > before[i]);

    if (type === 'go' && arg.kind === 'beast') { // it may walk on or run, so the way is found anew at every step
      const a = arg.beast;
      for (let n = 0; n < STROLL && a.hp > 0 && dist(me, a) > 1; n++) {
        const next = this.search({ x: me.x, z: me.z }, a)?.[0];
        if (!next) { yield* wait(1, false); return { text: 'You found no way to get there.' }; }
        Object.assign(me, next);
        this.pass(true);
        this.look();
        yield;
        if (me.dead) return { text: '' };
        if (me.struck) return { text: 'You were stopped on the way.' };
      }
      return { text: a.hp > 0 && dist(me, a) <= 1 ? `You reached the ${a.kind.name}.` : `The ${a.kind.name} got away from you.` };
    }
    if (type === 'go' || type === 'explore') {
      let path, distant = false;
      if (type === 'go') {
        path = this.search({ x: me.x, z: me.z }, arg);
        if (!path) { yield* wait(1, false); return { text: 'You found no way to get there.' }; }
        if (arg.kind === 'sign' && path.length > STROLL) { path.length = STROLL; distant = true; }
      } else {
        path = [];
        for (let i = 1; i <= STROLL && this.walkable(me.x + arg.dx * i, me.z + arg.dz * i); i++) path.push({ x: me.x + arg.dx * i, z: me.z + arg.dz * i });
      }
      const had = new Set(Object.keys(this.known)), finds = me.finds;
      // Only a stroll that truly brought something new is remembered as one worth taking.
      const told = (text) => (arg.cross && me.finds > finds
        ? { text: `${text} You felt awake.`, lesson: { key: 'crossing the narrow bridge', felt: 'Another land, unlike your own. You felt awake.', shown: 'crossed the narrow bridge', good: 1 } }
        : type === 'explore' && me.finds > finds
        ? { text: `${text} You felt awake.`, lesson: { key: 'exploring', felt: 'New ground. You felt awake.', shown: 'wandered off and looked livelier for it', good: 1 } } : { text });
      for (const p of path) {
        me.x = p.x; me.z = p.z;
        this.pass(true);
        this.look();
        yield;
        if (me.dead) return { text: '' };
        if (me.struck) return { text: 'You were stopped on the way.' };
        // A walk with a goal is finished: the goal may be the cure for what the body cries about.
        if (type === 'go') continue;
        // A voice is heard but does not turn anyone back; only the body's own alarm does.
        if (this.alarm().some((v, i) => v > before[i])) return told('You stopped on the way because your body cried out.');
      }
      const fresh = Object.keys(this.known).filter((k) => !had.has(k));
      return told((distant ? 'You came closer to it.' : type === 'go' ? 'You arrived.' : 'You walked a while.') + (fresh.length ? ` You noticed something new: ${fresh.join(', ')}.` : ''));
    }
    if (type === 'go') { if (arg.kind === 'pool') moods.cue(me, 'drinking', this.tick); else if (arg.thing?.species !== undefined) moods.cue(me, `eating ${arg.thing.species}`, this.tick); }
    if (arg?.thing && ['eat', 'pick', 'gather'].includes(type) && arg.thing.ready > this.tick) { if (type !== 'gather') this.reward(me, `eating ${arg.thing.species}`, 0); yield* wait(1, false); return { text: 'It was gone.' }; }
    const other = arg?.at || arg?.to || arg?.from;
    const beast = other?.kind?.name;
    if (other && (dist(me, other) > 1 || (beast && (type === 'butcher' ? other.meat : other.hp) <= 0))) { yield* wait(1, false); return { text: `${beast ? `The ${beast}` : this.Kin(other)} was no longer beside you.` }; }
    if (type === 'butcher') {
      yield* wait(2, true);
      let n = 0;
      while (other.meat > 0 && me.held.length < HELD_MAX) { other.meat--; me.held.push(RAW); n++; }
      return { text: n ? `You tore off ${n > 1 ? `${n} pieces` : 'a piece'} of raw meat.` : 'Nothing was left on it.' };
    }
    if (type === 'roast') {
      const n = me.held.filter((s) => s === RAW).length;
      yield* wait(2, false);
      me.held = me.held.map((s) => (s === RAW ? ROAST : s));
      this.reward(me, 'cooking', 0.3);
      const felt = 'It hisses and browns, and a rich smell rises.';
      return { text: n ? felt : 'You had none left.', lesson: { key: 'holding meat over a fire', felt, shown: 'browned meat over the flames', good: 1 } };
    }
    if (type === 'touch') {
      yield* wait(1, false);
      if (other.kind.wild) { this.beasts.bite(other, me); return { text: `You reached out to the ${beast}.` }; }
      this.duet('touch', me, other);
      this.reward(me, `touch ${beast}`, 0.4);
      moods.pulse(me, 5);
      const felt = 'Its coat is warm and soft. It lets you.';
      return { text: felt, lesson: { key: `meeting the ${beast}`, felt, shown: `laid a hand on the ${beast}, which stood still`, good: 1 } };
    }
    if (type === 'strike' && beast) {
      const hard = (me.sticks ? 20 : 12) * (me.energy > 25 && me.health > 25 ? 1 : 0.6);
      me.energy = clamp(me.energy - 3);
      this.duet('strike', me, other);
      this.beasts.struck(other, me, hard);
      this.reward(me, 'hunting', other.hp <= 0 ? 0.6 : 0.1);
      yield* wait(1, true);
      return { text: other.hp <= 0 ? `The ${beast} fell and lies still.` : `You hit the ${beast}, which now looks ${this.beasts.looks(other)}.` };
    }
    if (type === 'eat') {
      const sp = this.species[arg.thing ? arg.thing.species : arg.held];
      const spent = arg.thing ? this.harvest(arg.thing) : '';
      if (!arg.thing) me.held.splice(me.held.indexOf(arg.held), 1);
      yield* wait(1, false);
      const e = sp.effect, lack = { food: 100 - me.energy, meat: 100 - me.energy, juicy: 100 - me.water, heal: 100 - me.health, warm: 100 - me.warmth }[e.kind];
      if (lack !== undefined) this.reward(me, `eating ${sp.id}`, 0.3 + lack * 0.007);
      else if (e.kind !== 'dream') this.reward(me, `eating ${sp.id}`, e.kind === 'poison' ? -0.8 : -0.1); // the mushroom leaves these alone too
      if (arg.thing?.planter === me.i && lack !== undefined) this.reward(me, 'harvest', 0.4);
      me.energy = clamp(me.energy + e.energy);
      me.water = clamp(me.water + e.water);
      if (e.warmth) me.warmth = clamp(me.warmth + e.warmth);
      if (e.health > 0) me.health = clamp(me.health + e.health);
      if (e.health < 0) this.damage('poison', -e.health);
      const shown = { food: 'looked stronger afterwards', meat: 'looked stronger afterwards', juicy: 'looked refreshed afterwards', empty: 'seemed no better or worse', dream: 'seemed no better or worse', heal: 'stood straighter, its wounds closing', warm: 'steamed gently in the air', poison: 'doubled over in pain' }[e.kind];
      const lesson = { key: `eating the ${sp.name}`, felt: e.feel, shown, good: e.kind === 'poison' ? -1 : ['empty', 'dream'].includes(e.kind) ? 0 : 1 };
      if (e.kind === 'dream') me.trip = Math.min(this.tick + TRIP * 1.5, Math.max(me.trip, this.tick) + TRIP);
      if (me.dead) return { text: e.feel, lesson };
      let text = e.feel;
      if (!['dream', 'meat'].includes(e.kind) && me.seeds.length < HELD_MAX) { me.seeds.push(sp.id); text += ' A hard seed was inside, and you kept it.'; }
      if (arg.thing?.planter === me.i && e.kind !== 'poison') return { text: `${text} It grew from the seed you planted.${spent}`, lesson: { key: 'planting seeds', felt: 'The seed grew and gave several fruits.', shown: 'gathered several fruits from the plant it had sown', good: 1 }, also: lesson };
      return { text: text + spent, lesson };
    }
    if (type === 'pick') {
      const spent = this.harvest(arg.thing);
      me.held.push(arg.thing.species);
      yield* wait(1, false);
      return { text: `You now carry it.${spent}` };
    }
    if (type === 'drink') {
      yield* wait(2, false);
      if (arg === 'pool') {
        this.reward(me, 'drinking', 0.1 + (100 - me.water) * 0.008);
        me.water = clamp(me.water + WATERS.pool.water);
        return { text: 'Your thirst fades.', lesson: { key: `drinking from the ${this.hollows.pool}`, felt: 'Your thirst fades.', shown: 'looked refreshed afterwards', good: 1 } };
      }
      this.reward(me, 'bad drink', -0.5);
      me.water = clamp(me.water + WATERS.sea.water);
      this.damage('bad water', -WATERS.sea.health);
      const felt = 'You gag. Your thirst grows.';
      return { text: felt, lesson: { key: `drinking from the ${this.hollows.sea}`, felt, shown: 'gagged and looked worse', good: -1 } };
    }
    if (type === 'gather') {
      arg.thing.ready = this.tick + 70;
      yield* wait(2, true);
      me.sticks += 3;
      return { text: 'You gathered three sticks.' };
    }
    if (type === 'fire') {
      me.sticks -= 3;
      this.fires.push({ x: me.x, z: me.z, until: this.tick + 26, by: me.i });
      yield* wait(1, false);
      this.reward(me, 'fire', me.warmth < 60 ? 0.7 : 0.25);
      const felt = 'Flames rise. Warmth reaches your skin.';
      return { text: felt, lesson: { key: 'making a fire', felt, shown: 'warmed up beside the flames', good: 1 } };
    }
    if (type === 'plant') {
      const at = this.soil(true);
      if (!at) { yield* wait(1, false); return { text: 'There was no free soil.' }; }
      me.seeds.splice(me.seeds.indexOf(arg.seed), 1);
      let wet = this.tiles[at.z][at.x] === 'marsh';
      for (let z = at.z - 4; z <= at.z + 4; z++) for (let x = at.x - 4; x <= at.x + 4; x++) wet ||= this.tiles[z]?.[x] === 'pool';
      const time = wet ? 50 : 90; // damp soil near a pool grows faster
      this.things.push({ id: this.nextId++, kind: 'plant', species: arg.seed, ...at, ready: this.tick + time, since: this.tick, planter: me.i, watchers: this.watchers(me), left: 3 });
      yield* wait(2, true);
      return { text: `You pressed the seed into the soil. ${wet ? 'The soil is damp here.' : 'The soil is rather dry here.'}` };
    }
    if (type === 'tend') {
      yield* wait(3, true);
      arg.thing.ready = Math.max(this.tick, arg.thing.ready - 15);
      return { text: 'You loosened the soil and pulled weeds. It will ripen sooner.' };
    }
    if (type === 'give') {
      if (arg.held !== undefined) { me.held.splice(me.held.indexOf(arg.held), 1); other.held.push(arg.held); } else { me.sticks--; other.sticks++; }
      this.duet('give', me, other, arg.held ?? null);
      const what = arg.held !== undefined ? `a ${this.species[arg.held].name}` : 'a stick';
      this.tell(other, `${this.Kin(me, other)} gave you ${what}.`);
      // Help binds, most of all help in need, and giving warms the giver too.
      const need = other.energy < 35 || other.warmth < 35;
      moods.pulse(me, 6 + 8 * Math.max(0, moods.bondWith(me, other.i))); moods.grow(me, other.i, 0.06); this.reward(me, 'giving', 0.35);
      moods.pulse(other, 6 + 8 * Math.max(0, moods.bondWith(other, me.i))); moods.grow(other, me.i, need ? 0.2 : 0.1); this.reward(other, `gift ${me.i}`, need ? 0.8 : 0.5);
      yield* wait(1, false);
      return { text: `${this.Kin(other)} now has it.` };
    }
    if (type === 'snatch') {
      const sp = other.held.pop();
      this.duet('snatch', me, other, sp ?? null);
      yield* wait(1, true);
      if (sp === undefined) return { text: `${this.Kin(other)} had nothing left.` };
      me.held.push(sp);
      moods.grow(me, other.i, -0.05); this.reward(me, 'taking', 0.3);
      moods.harm(other, me.i, 0.35, this.tick);
      this.tell(other, `${this.Kin(me, other)} snatched your ${this.species[sp].name}!`, true, true);
      return { text: `You took a ${this.species[sp].name} from ${this.kin(other)}.` };
    }
    if (TENDER[type]) {
      const t = TENDER[type];
      this.duet(type, me, other);
      moods.touch(me, other.i, t.bond, this.tick);
      moods.touch(other, me.i, t.bond, this.tick);
      for (const b of [me, other]) b.warmth = clamp(b.warmth + 4);
      this.tell(other, `${this.Kin(me, other)} ${t.done}.`);
      yield* wait(2, false);
      return { text: `${t.felt} ${this.kin(other)}.` };
    }
    if (IDLE[type]) {
      const t = IDLE[type];
      this.reward(me, type, 0.25);
      if (type === 'hum') for (const b of this.others()) if (!b.dead && dist(b, me) <= HEARING && this.sees(b, me)) this.tell(b, `${this.Kin(me, b)} hums a tune.`, false);
      if (this.others().some((b) => !b.dead && dist(b, me) <= 3)) for (const b of this.beings) if (!b.dead && dist(b, me) <= 3) moods.pulse(b, 2);
      yield* wait(t.ticks, !!t.effort);
      return { text: (this.night && t.night) || t.day };
    }
    if (type === 'strike') {
      const hard = (me.sticks ? 20 : 12) * (me.energy > 25 && me.health > 25 ? 1 : 0.6);
      me.energy = clamp(me.energy - 3);
      this.duet('strike', me, other);
      moods.pulse(me, -10); moods.grow(me, other.i, -0.15);
      moods.harm(other, me.i, 0.55, this.tick);
      this.tell(other, `${this.Kin(me, other)} struck you${me.sticks ? ' with a stick' : ''}! It hurts.`, true, true);
      this.damage(`killed by ${me.name}`, hard, other);
      yield* wait(1, true);
      return { text: other.dead ? `${this.Kin(other)} fell and died.` : `You hit ${this.kin(other)}, who now looks ${this.looks(other)}.` };
    }
    if (type === 'loot') {
      while (other.held.length && me.held.length < HELD_MAX) me.held.push(other.held.pop());
      while (other.seeds.length && me.seeds.length < HELD_MAX) me.seeds.push(other.seeds.pop());
      me.sticks += other.sticks;
      other.sticks = 0;
      yield* wait(1, false);
      return { text: 'You took what you could carry.' };
    }
    if (type === 'shelter') {
      const at = this.soil();
      if (!at) { yield* wait(1, false); return { text: 'There was no room for it.' }; }
      me.sticks -= SHELTER_STICKS;
      this.shelters.push({ ...at, by: me.i, watchers: this.watchers(me), until: this.tick + SHELTER_LASTS });
      yield* wait(4, true);
      this.reward(me, 'building', 0.8);
      me.fresh = this.tick;
      const felt = 'A roof of sticks stands. The wind stays outside.';
      return { text: felt, lesson: { key: 'resting in a shelter', felt, shown: 'built walls of sticks against the wind', good: 1 } };
    }
    if (type === 'mend') {
      me.sticks -= 2;
      arg.shelter.until = Math.min(this.tick + SHELTER_LASTS, arg.shelter.until + DAY);
      yield* wait(2, true);
      return { text: 'You mended the walls. It will stand longer.' };
    }
    if (type === 'feed') {
      me.sticks--;
      arg.fire.until += 9;
      yield* wait(1, false);
      return { text: 'The fire grows and will last longer.' };
    }
    // rest
    const start = me.warmth;
    for (let i = 0; i < 8 && !me.dead; i++) {
      this.pass(false);
      yield;
      if (urgent()) break;
    }
    if (this.inShelter() && this.night) return { text: 'You rested. The cold stayed outside.', lesson: { key: 'resting in a shelter', felt: 'The cold stayed outside.', shown: 'slept warm inside the shelter', good: 1 } };
    if (me.warmth < start - 5) return { text: 'You rested, but the cold crept into you.', lesson: { key: 'resting at night without a fire', felt: 'The cold crept into you.', shown: 'lay shivering', good: -1 } };
    return { text: 'You rested.' };
  }
}
