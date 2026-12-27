// Turns recorded actions into short news lines, from one creature's point of view.
const bare = (s) => s.replace(/^the /, '').replace(/^unripe /, '').replace(/ (you|[A-Z][a-z]+) planted$/, '').replace(/ you carry$/, '').replace(/^(shelter) \w+ built$/, '$1').replace(/^creature$/, 'someone');
const owner = (s) => s.match(/ ([A-Z][a-z]+) planted$/)?.[1];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// [pattern, while it happens, once done]
const PHRASES = [
  [/^(?:go (?:back )?to the|walk up to) (.+)$/, (x) => `Walking to ${bare(x)}`, (x) => `Reached ${bare(x)}`],
  [/^take meat from the dead (.+)$/, (x) => `Cutting up a ${x}`, (x) => `Took meat from a ${x}`],
  [/^hold the raw meat over the fire$/, () => 'Roasting meat', () => 'Roasted meat'],
  [/^strike the (.+ beast)$/, (x) => `Attacking a ${x}`, (x) => `Struck a ${x}`],
  [/^touch the (.+)$/, (x) => `Touching a ${x}`, (x) => `Touched a ${x}`],
  [/^bitten by the (.+)$/, (x) => `Bitten by a ${x}`, (x) => `Bitten by a ${x}`],
  [/^eat the (.+)$/, (x) => `Eating ${bare(x)}`, (x) => `Ate ${bare(x)}`],
  [/^drink from the still pool$/, () => 'Drinking fresh water', () => 'Drank fresh water'],
  [/^drink from the endless water$/, () => 'Drinking sea water', () => 'Drank sea water'],
  [/^pick the (.+) and carry it$/, (x) => `Picking ${bare(x)}`, (x) => `Picked ${bare(x)}`],
  [/^cross the narrow bridge$/, () => 'Crossing the bridge', () => 'Crossed the bridge'],
  [/^gather sticks/, () => 'Gathering sticks', () => 'Gathered sticks'],
  [/^plant a seed of the (.+) here$/, (x) => `Planting ${x}`, (x) => `Planted ${x}`],
  [/^tend the (.+)$/, (x) => `Tending ${bare(x)}`, (x) => `Tended ${bare(x)}`],
  [/^give a (.+) to (\w+)$/, (x, to) => `Giving ${x} to ${to}`, (x, to) => `Gave ${x} to ${to}`],
  [/^snatch food from (\w+)$/, (x) => `Stealing from ${x}`, (x) => `Stole food from ${x}`],
  [/^strike (\w+)$/, (x) => `Attacking ${x}`, (x) => `Struck ${x}`],
  [/^search the body of (\w+)$/, (x) => `Searching ${x}'s body`, (x) => `Took ${x}'s things`],
  [/^make a fire/, () => 'Making a fire', () => 'Made a fire'],
  [/^put a stick on the fire$/, () => 'Feeding the fire', () => 'Fed the fire'],
  [/^build a shelter/, () => 'Building a shelter', () => 'Built a shelter'],
  [/^mend the shelter( \w+ built)?$/, () => 'Mending the shelter', () => 'Mended the shelter'],
  [/^hug (\w+)$/, (x) => `Hugging ${x}`, (x) => `Hugged ${x}`],
  [/^kiss (\w+)$/, (x) => `Kissing ${x}`, (x) => `Kissed ${x}`],
  [/^lean against (\w+)$/, (x) => `Leaning on ${x}`, (x) => `Leaned on ${x}`],
  [/^lie back and watch the sky$/, () => 'Watching the sky', () => 'Watched the sky'],
  [/^hum a tune$/, () => 'Humming a tune', () => 'Hummed a tune'],
  [/^play with a pebble$/, () => 'Playing with a pebble', () => 'Played with a pebble'],
  [/^dance about$/, () => 'Dancing', () => 'Danced'],
  [/^rest in the shelter$/, () => 'Resting in the shelter', () => 'Rested in the shelter'],
  [/^rest here$/, () => 'Resting', () => 'Rested'],
  [/^explore to the (\w+)$/, (x) => `Exploring ${x}`, (x) => `Explored ${x}`],
];
const say = (label, tense) => {
  for (const p of PHRASES) { const m = label.match(p[0]); if (m) return p[tense](...m.slice(1)); }
  return cap(label);
};
export const doing = (label) => say(label, 1);

// How it turned out, read from the result the creature itself was given.
function done(e) {
  const { text, detail } = e;
  if (/^You (were )?stopped/.test(detail)) return { text: `Stopped: ${doing(text).toLowerCase()}`, mood: '' };
  if (/^You came closer/.test(detail)) return { text: say(text, 1), mood: '' };
  if (/^You found no way/.test(detail)) return { text: 'Found no way there', mood: '' };
  if (/It was gone|no longer beside you|nothing left|no free soil/.test(detail)) return { text: `Failed: ${doing(text).toLowerCase()}`, mood: 'bad' };
  const line = say(text, 2);
  if (/retch|throat burns|turns to ice/i.test(detail)) return { text: `${line}: poisonous!`, mood: 'bad' };
  if (/gag/i.test(detail)) return { text: `${line}: feels worse`, mood: 'bad' };
  if (e.kind === 'eat' && / bud\b/.test(text)) return { text: line, mood: 'dream' };
  if (/tasteless/.test(detail)) return { text: `${line}: no use`, mood: '' };
  if (/cold crept/.test(detail)) return { text: `${line} in the cold`, mood: 'bad' };
  if (/fell and lies still/.test(detail)) return { text: `Killed a ${text.replace('strike the ', '')}`, mood: 'good' };
  if (/got away from you/.test(detail)) return { text: `Lost ${bare(text.replace('walk up to ', ''))}`, mood: '' };
  if (e.kind === 'bitten') return { text: line, mood: 'bad' };
  if (/fell and died/.test(detail)) return { text: `Killed ${text.replace('strike ', '')}`, mood: 'bad' };
  if (e.kind === 'eat' && owner(text)) return { text: `${line} (${owner(text)}'s crop)`, mood: 'good' };
  if (e.kind === 'strike' || e.kind === 'snatch') return { text: line, mood: 'bad' };
  return { text: line, mood: ['eat', 'roast', 'butcher', 'touch', 'drink', 'plant', 'give', 'fire', 'shelter', 'hug', 'kiss', 'lean', 'sky', 'hum', 'pebble', 'dance'].includes(e.kind) ? 'good' : '' };
}

const TO_ME = { strike: (n) => [`Struck by ${n}`, 'bad'], snatch: (n) => [`Robbed by ${n}`, 'bad'], give: (n) => [`Got a gift from ${n}`, 'good'], hug: (n) => [`Hugged by ${n}`, 'good'], kiss: (n) => [`Kissed by ${n}`, 'good'], lean: (n) => [`${n} leaned on them`, 'good'] };

// Newest first. The same thing in a row becomes one line with a count.
export function news(log, who, names, max = 4) {
  const out = [];
  for (const e of log) {
    if (e.kind === 'say') continue;
    let item = null;
    if (e.who === who) item = e.kind === 'died' ? { text: 'Died', mood: 'bad' } : e.kind === 'failed' ? { text: 'Hesitated', mood: '' } : done(e);
    else if (TO_ME[e.kind] && e.text.split(/ to | from |^strike |^hug |^kiss |^lean against /).pop() === names[who] && !/no longer beside|nothing left/.test(e.detail)) {
      const [text, mood] = TO_ME[e.kind](names[e.who]);
      item = { text, mood };
    }
    if (!item) continue;
    const top = out.at(-1);
    if (top?.text === item.text) { top.count++; continue; }
    if (out.length === max) break;
    out.push({ ...item, count: 1 });
  }
  return out;
}
