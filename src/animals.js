// Beasts that follow simple rules; no language model thinks for them. Grazers eat grass and fruit,
// also from plants the creatures sowed. Hunters eat grazers and, when hungry, go for creatures too.
// All of them can be struck, killed and eaten.
//
// What a creature is told is only what it could see: a size, a coat and what the beast is doing.
// Coats are drawn per world and there is a hunter and a grazer of either size, so no name tells
// which kind is dangerous.
const DAY = 96;
export const KINDS = [
  { size: 'small', wild: false, hp: 16, meat: 1, herd: 9, shy: 0.55 },
  { size: 'large', wild: false, hp: 42, meat: 3, herd: 8, shy: 0 },
  { size: 'small', wild: true, hp: 28, meat: 1, herd: 4, bite: 7 },
  { size: 'large', wild: true, hp: 58, meat: 3, herd: 3, bite: 13 },
];
export const COATS = ['striped', 'spotted', 'dusky', 'pale'];
const TASTY = new Set(['food', 'juicy', 'heal', 'warm']);
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const far = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
const nearest = (from, list, within) => {
  let best = null, d = within + 1;
  for (const o of list) { const k = far(from, o); if (k < d) { d = k; best = o; } }
  return best;
};

export class Beasts {
  constructor(world, coats, r) {
    Object.assign(this, { world, r, next: 1, list: [], carcasses: [] });
    this.kinds = KINDS.map((k, i) => ({ ...k, id: i, coat: coats[i], name: `${k.size} ${coats[i]} beast` }));
    this.land = [];
    world.tiles.forEach((row, z) => row.forEach((t, x) => { if (this.open(x, z) && !['moss', 'dust'].includes(t)) this.land.push({ x, z }); }));
    for (const k of this.kinds) {
      // Herds start together; hunters start alone and well away from every birthplace.
      let spot = null;
      for (let i = 0; i < k.herd; i++) {
        if (!spot || k.wild || i % 3 === 0) spot = this.place(k.wild ? 14 : 5);
        if (spot) this.add(k, this.free(spot) || spot);
      }
    }
  }
  open(x, z) { return this.world.walkable(x, z) && this.world.tiles[z][x] !== 'bridge'; }
  add(kind, { x, z }) { this.list.push({ id: this.next++, kind, x, z, hp: kind.hp, hunger: this.r() * 45, doing: 'wandering', prey: null, chase: 0, charge: 0, side: 1, wait: 0, fear: 0, foe: null }); }
  place(away) {
    for (let i = 0; i < 80 && this.land.length; i++) {
      const p = this.land[Math.floor(this.r() * this.land.length)];
      if (this.world.beings.every((b) => far(b, p) >= away)) return p;
    }
    return null;
  }
  free(p) { const [dx, dz] = AROUND[Math.floor(this.r() * 8)]; return this.open(p.x + dx, p.z + dz) ? { x: p.x + dx, z: p.z + dz } : null; }

  // One tile towards a goal, or away from it. When nothing brings it closer it tries any way at all.
  step(a, goal, away = false) {
    const taken = (x, z) => this.list.some((o) => o !== a && o.x === x && o.z === z) || this.world.beings.some((b) => !b.dead && b.x === x && b.z === z);
    const now = (a.x - goal.x) ** 2 + (a.z - goal.z) ** 2, sign = away ? -1 : 1;
    let best = null, score = sign * now;
    const ways = AROUND.map(([dx, dz]) => ({ x: a.x + dx, z: a.z + dz })).filter((p) => this.open(p.x, p.z) && !taken(p.x, p.z));
    for (const p of ways) { const s = sign * ((p.x - goal.x) ** 2 + (p.z - goal.z) ** 2); if (s < score) { score = s; best = p; } }
    best ||= ways[Math.floor(this.r() * ways.length)];
    if (best) Object.assign(a, best);
  }
  wander(a) { this.step(a, { x: a.x + Math.round(this.r() * 8 - 4), z: a.z + Math.round(this.r() * 8 - 4) }); }

  // Flames and walls keep hunters off.
  safe(b) { const { fires, shelters } = this.world; return fires.some((f) => far(f, b) <= 2) || shelters.some((s) => far(s, b) <= 1); }

  tick() {
    const { world } = this;
    this.carcasses = this.carcasses.filter((c) => c.until > world.tick && c.meat > 0);
    for (const a of [...this.list]) {
      if (a.hp <= 0) continue;
      a.hunger = Math.min(100, a.hunger + 0.55);
      a.hp = Math.min(a.kind.hp, a.hp + 0.12);
      if (a.wait > 0) a.wait--;
      if (a.fear > 0) a.fear--;
      if (a.kind.wild) this.prowl(a); else this.graze(a);
    }
    // Young ones turn up out of sight, so a land hunted empty fills again slowly.
    if (world.tick % (DAY / 2) === 0) for (const k of this.kinds) if (this.list.filter((a) => a.kind === k).length < k.herd) { const p = this.place(12); if (p) this.add(k, p); }
  }

  graze(a) {
    const { world, r } = this, people = world.beings.filter((b) => !b.dead);
    const hunter = nearest(a, this.list.filter((o) => o.kind.wild && ((o.prey === a && o.charge) || far(o, a) <= 3)), 6);
    const foe = a.fear > 0 ? nearest(a, people.filter((b) => b.i === a.foe), 7) : null;
    const near = a.kind.shy && r() < a.kind.shy ? nearest(a, people, 2) : null;
    const threat = hunter || foe || near;
    if (threat) {
      a.doing = 'running away';
      if (r() > 0.28) this.step(a, threat, true); // a stumble now and then lets a pursuer catch up
      return;
    }
    if (a.wait > 0) return; // still chewing
    if (world.night && a.hunger < 90) { a.doing = 'lying down'; return; }
    if (a.hunger > 45) {
      const ripe = nearest(a, world.things.filter((t) => t.kind === 'plant' && t.ready <= world.tick && TASTY.has(world.species[t.species].effect.kind)), 9);
      if (ripe && far(a, ripe) <= 1) {
        a.doing = `eating the ${world.species[ripe.species].name}`;
        a.hunger = Math.max(0, a.hunger - 60);
        a.wait = 3;
        world.harvest(ripe, true);
        return;
      }
      if (ripe) { const was = far(a, ripe); this.step(a, ripe); a.doing = 'wandering'; if (far(a, ripe) < was || r() < 0.6) return; }
    }
    a.doing = 'grazing';
    a.hunger = Math.max(0, a.hunger - 0.8);
    if (r() > 0.35) return;
    const mate = nearest(a, this.list.filter((o) => o !== a && o.kind === a.kind), 16);
    if (mate && far(a, mate) > 3) this.step(a, mate); else this.wander(a);
  }

  prowl(a) {
    const { world, r } = this, people = world.beings.filter((b) => !b.dead);
    if (a.fear > 0) {
      const from = nearest(a, people, 10);
      a.doing = from ? 'running away' : 'lying down';
      a.prey = null;
      if (from) this.step(a, from, true);
      return;
    }
    const isBeing = (o) => o.energy !== undefined;
    const alive = (o) => (isBeing(o) ? !o.dead && !this.safe(o) : o.hp > 0);
    const giveUp = (sated) => { a.prey = null; a.charge = 0; a.hunger = Math.max(0, a.hunger - sated); };
    if (a.prey && (!alive(a.prey) || far(a, a.prey) > 13)) giveUp(12);
    if (!a.prey && a.hunger > 50 && a.wait === 0) {
      // Grazers come first. People are tried only in real hunger, or when one is very near.
      const game = nearest(a, this.list.filter((o) => !o.kind.wild), 10);
      const person = nearest(a, people.filter((b) => !this.safe(b)), a.hunger > 68 ? (world.night ? 9 : 7) : 3);
      a.prey = person && (!game || far(a, person) + 2 < far(a, game)) ? person : game;
      Object.assign(a, { charge: 0, chase: 0 });
    }
    if (a.prey) { this.hunt(a, a.prey, isBeing(a.prey), giveUp); return; }
    if (a.wait > 0) return;
    a.doing = !world.night && a.hunger < 30 ? 'lying down' : 'wandering';
    if (a.doing === 'wandering' && r() < 0.5) this.wander(a);
  }

  // Creep up, rush, bite, spring back and circle, then rush again. A rush is fast but short.
  hunt(a, prey, isBeing, giveUp) {
    const { world, r } = this, d = far(a, prey);
    if (a.wait > 0) { // out of reach between two bites
      a.doing = 'circling';
      if (d < 2) this.step(a, prey, true);
      else { // sideways, always the same way round
        const [dx, dz] = [Math.sign(prey.x - a.x), Math.sign(prey.z - a.z)];
        this.step(a, { x: a.x - dz * 3 * a.side, z: a.z + dx * 3 * a.side });
      }
      return;
    }
    if (!a.charge && d > 4) { // not noticed yet, or so it hopes
      a.doing = 'creeping';
      if (++a.chase > 24) return giveUp(10);
      if (r() < 0.7) this.step(a, prey);
      return;
    }
    if (!a.charge && isBeing && world.sees(prey, a)) world.tell(prey, `The ${a.kind.name} rushes at you.`);
    a.charge++;
    a.doing = 'chasing';
    if (a.charge > 14) { a.wait = 8; return giveUp(18); } // out of breath
    for (let n = a.charge <= 4 ? 2 : 1; n > 0 && far(a, prey) > 1; n--) this.step(a, prey);
    if (far(a, prey) <= 1) this.bite(a, prey);
  }

  bite(a, prey) {
    Object.assign(a, { wait: 4 + Math.floor(this.r() * 3), charge: 1, side: this.r() < 0.5 ? 1 : -1, doing: 'biting' });
    this.world.duet('bite', a, prey);
    if (prey.energy !== undefined) {
      this.world.bitten(prey, a);
      const helped = this.world.beings.some((b) => b !== prey && !b.dead && far(b, prey) <= 2);
      if (prey.dead) Object.assign(a, { hunger: 0, prey: null });
      else if (helped && this.r() < 0.4) Object.assign(a, { fear: 10, prey: null }); // two are too many
      return;
    }
    prey.hp -= a.kind.bite * 1.8;
    if (prey.hp > 0) return;
    const c = this.fall(prey);
    c.meat--;
    Object.assign(a, { hunger: 0, prey: null, wait: 6, doing: 'eating a kill' });
  }
  fall(a) {
    this.list = this.list.filter((o) => o !== a);
    const c = { id: a.id, kind: a.kind, x: a.x, z: a.z, meat: a.kind.meat, until: this.world.tick + DAY * 1.5 };
    this.carcasses.push(c);
    return c;
  }
  // Struck by a creature: grazers run from it; hunters fight on until badly hurt.
  struck(a, by, hard) {
    a.hp -= hard;
    a.foe = by.i;
    if (a.hp <= 0) { this.fall(a); return; }
    if (!a.kind.wild || a.hp < a.kind.hp * 0.4) Object.assign(a, { fear: 24, prey: null });
    else Object.assign(a, { prey: by, charge: 1, wait: this.r() < 0.4 ? 5 : 2 }); // it springs back before it dares again
  }
  looks(a) { return a.hp <= 0 ? 'dead' : a.hp < a.kind.hp * 0.4 ? 'badly hurt' : a.hp < a.kind.hp * 0.75 ? 'hurt' : 'strong'; }
  // What an onlooker sees it doing.
  seen(a, me) {
    const mine = a.prey === me;
    return { chasing: mine ? 'coming straight at you' : 'chasing something', creeping: mine ? 'creeping towards you, low to the ground' : 'creeping, low to the ground', circling: mine ? 'circling you, teeth bared' : 'circling something', biting: mine ? 'baring its teeth at you' : 'biting something' }[a.doing] || a.doing;
  }
}
