// Dopamine and oxytocin, patterned on what is known of them in people (and, for lost partners, in
// pair-bonding voles). A game's worth of physiology: minutes become hours, but the shape is kept.
//
// Dopamine is not pleasure itself. It answers what is BETTER THAN EXPECTED: a surprise lifts it, a
// fully expected joy leaves it flat, a missing one lets it drop (Schultz's prediction error). A cue
// for something good lifts it a little ahead of time, and new things and places always count.
//
// Oxytocin answers warm closeness, but depends on WHO it is: a trusted partner's touch counts most,
// a stranger's little, that of someone who did harm not at all. It passes within hours. What lasts
// is the bond, which grows slowly from touch, help and time together, and breaks quickly from harm.
// When a bonded partner is gone, oxytocin and drive sink below those of one who was never close.
const DAY = 96;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));

export const newMoods = () => ({
  dopamine: 45, oxytocin: 12, expect: {}, debt: 0,
  bonds: {}, near: {}, touched: { n: 0, tick: 0 }, together: 0, // per partner: strength of the bond, when last close
  bonded: false, // someone has stirred it at least once
});

const fading = (value, ticks, half) => value * 0.5 ** (ticks / half);
export const expected = (b, key, tick) => (b.expect[key] ? fading(b.expect[key].value, tick - b.expect[key].tick, DAY * 1.5) : 0);

// Lifts count for less near the top; drops are felt in full.
const lift = (b, amount) => { b.dopamine = clamp(b.dopamine + (amount > 0 ? amount * (1 - b.dopamine / 105) * 1.25 : amount)); };

// value: how good this turned out, from -1 to 1. Returns how far it beat what was expected.
export function reward(b, key, value, tick) {
  const e = expected(b, key, tick), error = value - e;
  lift(b, error * (error > 0 ? 36 : 24));
  b.expect[key] = { value: e + error * 0.4, tick };
  if (error > 0) b.debt = Math.min(14, b.debt + error * 7); // after a high comes a low
  return error;
}
export const surprise = (b, amount) => lift(b, amount);
export const cue = (b, key, tick) => lift(b, Math.max(0, expected(b, key, tick)) * 9);

export const bondWith = (b, i) => b.bonds[i] ?? 0;
export function grow(b, i, amount) { // the stronger a bond, the slower it grows; harm takes from all of it
  const now = bondWith(b, i);
  b.bonds[i] = clamp(now + (amount > 0 ? amount * (1 - now) : amount), -1, 1);
}
export function pulse(b, amount) {
  b.bonded = true;
  b.oxytocin = clamp(b.oxytocin + (amount > 0 ? amount * (1 - b.oxytocin / 105) : amount));
}
// Being held by partner i. Repetition dulls it for some hours.
export function touch(b, i, strength, tick) {
  const bond = bondWith(b, i);
  b.near[i] = tick;
  if (bond < -0.1) { pulse(b, -3); return reward(b, `touch ${i}`, -0.3, tick); } // unwelcome
  const n = fading(b.touched.n, tick - b.touched.tick, DAY / 4);
  b.touched = { n: n + 1, tick };
  pulse(b, strength * (0.45 + 1.75 * Math.max(0, bond)) / (1 + n * 0.3));
  grow(b, i, 0.05);
  return reward(b, `touch ${i}`, 0.6, tick); // thrilling at first, then simply expected
}
export function harm(b, i, much, tick) { grow(b, i, -much); pulse(b, -45 * much); reward(b, 'harm', -0.7 * much, tick); }

// How much the most missed partner is missed, 0 to 1. Another trusted one nearby softens it.
export function longing(b, tick) {
  let most = 0, comfort = 0;
  for (const [i, bond] of Object.entries(b.bonds)) {
    const away = tick - (b.near[i] ?? tick);
    if (away <= 2) comfort = Math.max(comfort, bond);
    else most = Math.max(most, bond * clamp((away - DAY / 4) / (DAY / 2), 0, 1));
  }
  return clamp(most * (1 - 0.6 * Math.max(0, comfort)), 0, 1);
}

// Where dopamine settles by itself: lower the longer nothing new happens, after a high, and in longing.
export const tonic = (b, tick) => {
  const stale = clamp((tick - b.fresh - 20) / 60, 0, 1);
  return Math.max(9, 42 - 28 * stale - b.debt * 0.7 - 12 * longing(b, tick));
};

// One quarter of an hour. `close`: partners within reach, [index, ...].
export function pass(b, tick, close, resting) {
  for (const i of close) {
    const away = tick - (b.near[i] ?? tick), bond = bondWith(b, i);
    if (away > DAY / 2 && bond > 0.25) { lift(b, 26 * bond); pulse(b, 26 * bond); b.fresh = tick; } // reunion
    b.near[i] = tick;
    if (bond > -0.1) { b.bonded = true; grow(b, i, resting ? 0.003 : 0.0015); }
  }
  for (const i of Object.keys(b.bonds)) if (!close.includes(+i)) b.bonds[i] = fading(b.bonds[i], 1, DAY * 4); // absence, and grief, take days to fade
  const best = Math.max(0, ...close.map((i) => bondWith(b, i)));
  b.together = clamp(b.together + (close.length ? 1 / DAY : -2 / DAY), 0, 1);
  if (close.length) pulse(b, (resting ? 1.2 : 0.8) * (0.3 + 0.9 * best) * (1 - b.together * 0.35));
  const L = longing(b, tick);
  b.oxytocin = clamp(b.oxytocin + (12 - 11 * L - b.oxytocin) * 0.03);
  b.debt = fading(b.debt, 1, DAY / 4);
  b.dopamine = clamp(b.dopamine + (tonic(b, tick) - b.dopamine) * 0.045);
}
