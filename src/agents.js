import { RAW, rng } from './world.js';

// Baselines. The LLM only means something if it can be compared with these.
export class RandomAgent {
  name = 'random';
  constructor(seed) { this.r = rng(seed + 99); }
  async decide(world, options) { return { thought: '', option: options[Math.floor(this.r() * options.length)] }; }
}

// Hand-written survival rules that learn by tasting. A rough ceiling for this world.
export class RulesAgent {
  name = 'rules';
  constructor(seed) { this.r = rng(seed + 5); this.taste = {}; }
  async decide(world, options, life) {
    const m = world.me;
    for (const e of Object.values(life.felt)) this.taste[e.key] = e.good;
    const find = (re) => options.find((o) => re.test(o.label));
    const named = (verb, want) => options.find((o) => o.label.startsWith(verb) && world.species.some((s) => o.label.includes(s.name) && this.taste[`eating the ${s.name}`] === want));
    const cold = world.light > 0.5;
    let o;
    // A beast that comes at it is fought while strong and otherwise kept off with fire.
    const beasts = world.look().filter((s) => s.kind === 'beast'), foe = beasts.find((s) => s.beast.prey === m && s.d <= 2);
    if (foe) o = (m.health < 40 && m.sticks >= 3 && find(/^make a fire/)) || options.find((x) => x.type === 'strike' && x.arg.at === foe.beast) || find(/^make a fire/);
    if (!o && m.held.includes(RAW)) o = find(/^hold the raw meat/);
    if (!o && m.energy < 70) o = find(/^eat the roasted meat/) || find(/^take meat/) || find(/^go (back )?to the dead .* beast/);
    if (!o && m.water < 45) o = options.find((x) => x.label === `drink from the ${world.hollows.pool}`) || options.find((x) => x.label.endsWith(world.hollows.pool));
    if (!o && m.energy < 55) {
      o = named('eat', 1) || named('go', 1);
      if (!o && m.health > 45) o = named('eat', undefined) || named('go to', undefined);
    }
    // It hunts whatever has never bitten it, as long as it is in good shape.
    if (!o && m.energy < 65 && m.water > 50 && m.health > 60) {
      const game = beasts.find((s) => this.taste[s.about] !== -1);
      if (game) o = options.find((x) => x.type === 'strike' && x.arg.at === game.beast) || options.find((x) => x.type === 'go' && x.arg.beast === game.beast);
    }
    if (!o && m.sticks < 6) o = find(/^gather/) || find(/tree with/);
    if (!o && cold && !world.nearFire()) o = find(/^make a fire/) || find(/to the fire/);
    if (!o && cold && world.nearFire()) o = (world.fires[0].until - world.tick < 9 && find(/^put a stick/)) || find(/^rest/);
    if (!o) o = options.find((x) => x.type === 'plant' && this.taste[`eating the ${world.species[x.arg.seed].name}`] === 1);
    if (!o) o = named('pick', 1);
    if (!o && (m.water < 60 || m.energy < 60)) { const e = options.filter((x) => x.type === 'explore'); o = e[Math.floor(this.r() * e.length)]; }
    return { thought: '', option: o || find(/^rest/) };
  }
}

export const makeMind = async (name, seed, call) => {
  if (name === 'random') return new RandomAgent(seed);
  if (name === 'rules') return new RulesAgent(seed);
  const { Mind } = await import('./mind.js');
  const [model, memory = 'lineage'] = name.split('#'); // "model#none" or "model#life" limits memory
  return new Mind({ model, memory, seed, call });
};
