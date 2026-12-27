// How each action looks. A pose is a handful of numbers for the moment `t` (seconds since it began):
// y lift, lean forward, roll sideways, spin, head nod and tilt, arms (negative swings them forward),
// legs, how far to step towards the other, what is in hand, and which little sign floats up.
const { sin, abs, min, max, PI } = Math;
const still = { y: 0, lean: 0, roll: 0, spin: 0, nod: 0, tilt: 0, left: 0, right: 0, wide: 0.45, legs: 0, step: 0, gap: 0, hold: null, up: 0, puff: null, shut: false };
// [seconds it lasts, or 0 to go on until the next action, pose]
const ACTS = {
  eat: [2.6, (t) => ({ nod: 0.12 + sin(t * 13) * 0.07, left: -2.05 + sin(t * 9) * 0.12, right: -2.05 - sin(t * 9) * 0.12, wide: -0.25, hold: 'fruit', up: 0.13, size: max(0.15, 1 - t / 2.6) })],
  drink: [2.6, (t) => ({ y: -0.05, lean: 0.95, nod: 0.3 + sin(t * 9) * 0.08, left: -0.75, right: -0.75 })],
  pick: [1.5, (t) => ({ lean: 0.22, left: -0.4, right: t < 0.6 ? -1.9 : -1.2, hold: t > 0.5 ? 'fruit' : null })],
  gather: [2, (t) => ({ lean: 0.7 + sin(t * 6) * 0.2, left: -1.1, right: -1.1 + sin(t * 6) * 0.3, hold: 'stick' })],
  plant: [2.4, (t) => ({ y: -0.13, lean: 0.62, nod: 0.2, legs: -0.7, left: -1.15 + sin(t * 10) * 0.35, right: -1.15 - sin(t * 10) * 0.35 })],
  tend: [2.8, (t) => ({ y: -0.08, lean: 0.5, nod: 0.15, left: -1.15 + sin(t * 7) * 0.4, right: -1.15 - sin(t * 7) * 0.4 })],
  give: [2, (t) => ({ lean: 0.12, left: -1.5, right: -1.5, wide: 0, hold: 'gift', up: -0.05, step: min(1, t * 3), gap: 0.75 })],
  snatch: [1, (t) => ({ lean: 0.4, left: -1.7, right: -1.7, step: sin(min(1, t * 1.6) * PI), gap: 0.55 })],
  strike: [0.8, (t) => ({ lean: t < 0.25 ? -0.2 : 0.35, left: -0.4, right: t < 0.25 ? -3 : -0.9, roll: t < 0.25 ? 0.12 : -0.1, step: sin(min(1, t * 1.5) * PI), gap: 0.6, hold: 'weapon' })],
  loot: [1.8, (t) => ({ lean: 0.95, left: -1 + sin(t * 9) * 0.3, right: -1 - sin(t * 9) * 0.3 })],
  butcher: [2.4, (t) => ({ y: -0.13, lean: 0.6, legs: -0.8, nod: 0.25, left: -1.1, right: -1.15 + sin(t * 9) * 0.35 })],
  roast: [0, (t) => ({ lean: 0.25, nod: 0.12, left: -1.2, right: -1.25 + sin(t * 2) * 0.08, wide: 0, hold: 'fruit', up: -0.08 })],
  touch: [2.4, (t) => ({ lean: 0.3, nod: 0.15, left: -0.2, right: -1.35 + sin(t * 4) * 0.15, wide: 0.1 })],
  fire: [2.2, (t) => ({ y: -0.14, lean: 0.55, legs: -0.8, nod: 0.2, wide: -0.1, left: -1.3 + sin(t * 26) * 0.16, right: -1.3 - sin(t * 26) * 0.16, hold: 'stick' })],
  feed: [1.3, (t) => ({ lean: 0.2, left: -0.3, right: t < 0.45 ? -2.3 : -0.9, hold: t < 0.5 ? 'stick' : null })],
  shelter: [3.4, (t) => ({ lean: 0.28, nod: -0.1, left: -1.3, right: -1.7 + abs(sin(t * 8)) * 0.9, hold: 'stick' })],
  mend: [2.2, (t) => ({ lean: 0.28, left: -1.3, right: -1.7 + abs(sin(t * 8)) * 0.9, hold: 'stick' })],
  rest: [0, (t) => ({ y: -0.13, lean: 0.06 + sin(t * 1.6) * 0.02, legs: -1.35, nod: 0.34, left: -0.5, right: -0.5, wide: 0.1, shut: true, puff: 'z' })],
  sky: [0, (t) => ({ y: 0.2, lean: -1.42, left: -2.8, right: -2.8, wide: 0.7, legs: -0.15 + sin(t * 1.3) * 0.08 })],
  hum: [6, (t) => ({ roll: sin(t * 2.6) * 0.1, tilt: sin(t * 2.6) * 0.22, nod: -0.12, left: sin(t * 2.6) * 0.25, right: -sin(t * 2.6) * 0.25, puff: '♪' })],
  pebble: [6, (t) => ({ nod: -0.2 + abs(sin(t * 3)) * -0.25, left: -1.25, right: -1.25 - abs(sin(t * 3 + 0.4)) * 0.25, wide: -0.15, hold: 'pebble', up: abs(sin(t * 3)) * 0.55 })],
  dance: [6, (t) => ({ y: abs(sin(t * 7)) * 0.13, spin: sin(t * 1.4) * 2.6, roll: sin(t * 7) * 0.15, left: -2.3 + sin(t * 7) * 0.8, right: -2.3 - sin(t * 7) * 0.8, wide: 0.7, legs: sin(t * 7) * 0.35, puff: '♪' })],
  hug: [3.6, (t) => ({ lean: 0.1, tilt: 0.25, left: -1.45, right: -1.45, wide: -0.35, step: min(1, t * 2), gap: 0.46, roll: sin(t * 2.2) * 0.05, shut: true, puff: '♥' })],
  kiss: [2.4, (t) => ({ lean: 0.16 * sin(min(1, t / 0.6) * PI / 2), nod: -0.08, left: 0.35, right: 0.35, step: min(1, t * 2.2), gap: 0.56, shut: t > 0.4, puff: '♥' })],
  lean: [6, (t) => ({ roll: 0.2 + sin(t * 1.2) * 0.02, tilt: 0.25, step: min(1, t * 1.5), gap: 0.56, shut: sin(t * 0.7) > 0, puff: '♥' })],
};
export const ACTIONS = Object.keys(ACTS);
export function pose(doing, t) {
  const act = ACTS[doing];
  if (!act || (act[0] && t > act[0])) return still;
  return { ...still, ...act[1](t) };
}

// What two bodies do together. Both sides run on one clock, so a blow and the flinch from it, or an
// arm held out and the hand that takes, meet at the same moment.
//   len: seconds; hit: when they touch; gap: distance between them then; share: who walks how much of the way
//   from, to: the two sides as creatures; beastFrom, beastTo: the same sides as beasts
const ease = (t, a, b) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const after = (t, hit, fade) => (t < hit ? 0 : max(0, 1 - (t - hit) / fade)); // a jolt that dies away
const recoil = (hit) => (t) => { const guard = ease(t, hit - 0.25, hit), jolt = after(t, hit, 0.55); return { lean: -0.12 * guard - 0.42 * jolt, nod: -0.3 * jolt, roll: 0.16 * jolt, left: -1.9 * guard * (1 - ease(t, 0.8, 1.1)), right: -1.5 * guard * (1 - ease(t, 0.8, 1.1)), wide: 0.15, back: 0.24 * jolt, shut: jolt > 0.5 }; };
const flinch = (hit) => (t) => { const jolt = after(t, hit, 0.5); return { pitch: -0.28 * jolt, roll: 0.2 * jolt, dip: -0.4 * jolt, back: 0.25 * jolt }; };
export const DUETS = {
  hug: { len: 2.8, hit: 0.5, gap: 0.25, share: [0.5, 0.5],
    from: (t) => ({ lean: 0.06, tilt: 0.24 * ease(t, 0.2, 0.6), left: -1.5 * ease(t, 0, 0.45), right: -1.25 * ease(t, 0, 0.45), wide: -0.5, roll: sin(t * 2.4) * 0.05, shut: t > 0.6, puff: '♥' }),
    to: (t) => ({ lean: 0.06, tilt: 0.24 * ease(t, 0.25, 0.65), left: -1.25 * ease(t, 0.12, 0.6), right: -1.5 * ease(t, 0.12, 0.6), wide: -0.5, roll: -sin(t * 2.4) * 0.05, shut: t > 0.7, puff: '♥' }) },
  kiss: { len: 2.4, hit: 0.6, gap: 0.3, share: [0.5, 0.5],
    from: (t) => ({ lean: 0.1 * ease(t, 0.2, 0.6), tilt: 0.16 * ease(t, 0.2, 0.6), left: -0.9 * ease(t, 0.1, 0.6), right: -0.9 * ease(t, 0.1, 0.6), wide: -0.1, shut: t > 0.55, puff: '♥' }),
    to: (t) => ({ lean: 0.1 * ease(t, 0.25, 0.6), tilt: 0.16 * ease(t, 0.25, 0.6), left: -0.7 * ease(t, 0.2, 0.7), right: -0.7 * ease(t, 0.2, 0.7), wide: -0.1, shut: t > 0.6, puff: '♥' }) },
  lean: { len: 2.8, hit: 0.6, gap: 0.27, share: [0.8, 0.2],
    from: (t) => ({ lean: 0.16 * ease(t, 0.2, 0.7), nod: 0.35 * ease(t, 0.3, 0.8), tilt: 0.3 * ease(t, 0.3, 0.8), left: -0.4, right: -0.4, wide: 0.1, shut: t > 0.7, puff: '♥' }),
    to: (t) => ({ nod: 0.12 * ease(t, 0.4, 0.9), left: -1.3 * ease(t, 0.3, 0.8), right: -1.3 * ease(t, 0.4, 0.9), wide: -0.4 }) },
  give: { len: 1.9, hit: 0.8, gap: 0.62, share: [0.6, 0.4],
    from: (t) => ({ lean: 0.1 * ease(t, 0, 0.5), nod: 0.1, left: -1.45 * ease(t, 0, 0.5) * (1 - ease(t, 1, 1.5)), right: -1.45 * ease(t, 0, 0.5) * (1 - ease(t, 1, 1.5)), wide: 0, hold: t < 0.8 ? 'gift' : null }),
    to: (t) => ({ lean: 0.08 * ease(t, 0.2, 0.7), nod: 0.2 * ease(t, 0.3, 0.8), left: -1.45 * ease(t, 0.3, 0.75) * (1 - 0.25 * ease(t, 1, 1.5)), right: -1.45 * ease(t, 0.3, 0.75) * (1 - 0.25 * ease(t, 1, 1.5)), wide: 0, hold: t >= 0.8 ? 'gift' : null }) },
  snatch: { len: 1.3, hit: 0.42, gap: 0.55, share: [0.9, 0.1],
    from: (t) => ({ lean: 0.4 * ease(t, 0, 0.35) * (1 - ease(t, 0.45, 0.8)), left: -1.6 * ease(t, 0, 0.3), right: -1.6 * ease(t, 0, 0.3), wide: 0, hold: t >= 0.42 ? 'gift' : null, back: 0.3 * ease(t, 0.45, 0.8) }),
    to: (t) => ({ lean: 0.28 * ease(t, 0.42, 0.7), left: -1.2 - 0.3 * ease(t, 0.42, 0.7), right: -1.2 - 0.3 * ease(t, 0.42, 0.7), wide: 0, nod: -0.15, hold: t < 0.42 ? 'gift' : null }) },
  strike: { len: 1.2, hit: 0.42, gap: 0.55, share: [0.9, 0.1],
    from: (t) => { const up = ease(t, 0, 0.28), down = ease(t, 0.3, 0.42); return { lean: -0.16 * up + 0.5 * down * (1 - ease(t, 0.7, 1.1)), spin: 0.35 * up - 0.6 * down * (1 - ease(t, 0.6, 1.1)), left: -0.5, right: -2.9 * up + 2.1 * down, hold: 'weapon' }; },
    to: recoil(0.42), beastTo: flinch(0.42) },
  touch: { len: 2, hit: 0.6, gap: 0.42, share: [0.9, 0.1],
    from: (t) => ({ lean: 0.22 * ease(t, 0, 0.6), nod: 0.2, right: -1.25 * ease(t, 0.1, 0.6) + sin(max(0, t - 0.6) * 5) * 0.12, left: -0.2, wide: 0.05 }),
    beastTo: (t) => ({ dip: -0.12 + 0.2 * ease(t, 0.6, 1), roll: 0.06 * ease(t, 0.6, 1) }) },
  bite: { len: 1.25, hit: 0.5, gap: -0.2, share: [0.95, 0.05],
    // Crouch, spring, close the jaws and shake, drop back.
    beastFrom: (t) => { const low = ease(t, 0, 0.22) * (1 - ease(t, 0.22, 0.34)), air = ease(t, 0.26, 0.45) * (1 - ease(t, 0.72, 0.95)); return { rise: -0.07 * low + 0.12 * air, pitch: 0.12 * low - 0.42 * air, dip: 0.15 * low + 0.1 * air, shake: t > 0.5 && t < 0.78 ? sin(t * 45) * 0.28 : 0, back: 0.35 * ease(t, 0.85, 1.25) }; },
    to: recoil(0.5), beastTo: flinch(0.5) },
};
// The two sides of a duet at one moment. An animal without a pose of its own simply stands.
export function duet(kind, side, beast, t) {
  const d = DUETS[kind], act = d[beast ? (side === 'from' ? 'beastFrom' : 'beastTo') : side];
  const near = ease(t, 0, d.hit) * (1 - ease(t, d.len - 0.35, d.len));
  return { ...(beast ? { rise: 0, pitch: 0, dip: 0, roll: 0, shake: 0 } : still), back: 0, ...(act ? act(t) : {}), near };
}
// When each one starts, in seconds: nobody can do two things at once, so later ones wait their turn.
export function schedule(list) {
  const free = new Map(), key = (r) => (r.beast !== undefined ? `a${r.beast}` : `b${r.being}`);
  const out = list.map((d) => { const start = max(free.get(key(d.from)) || 0, free.get(key(d.to)) || 0), end = start + DUETS[d.kind].len; free.set(key(d.from), end); free.set(key(d.to), end); return { ...d, start, end }; });
  // `wait`: how long the world should hold still. Beasts among themselves hold up nobody.
  return { list: out, wait: max(0, ...out.filter((d) => d.from.being !== undefined || d.to.being !== undefined).map((d) => d.end)) };
}
