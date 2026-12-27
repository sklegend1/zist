// The LLM as a mind: body feelings in, one constrained choice out.
import { ask, isLocal } from './llm.js';
import { body, surroundings } from './senses.js';
import { rng, shuffle } from './world.js';

// Never mentions AI, games or simulation, nor that anyone else exists. When another creature
// comes into view it is described as just that; everything else is for the mind to make of it.
// It says nothing about staying alive, about duties or about how to live: in tests such lines made
// models work through a list of chores even when full, warm and well. Hunger, cold and moods are felt
// from the body itself, and what sticks or seeds are good for shows when they are at hand.
const SELF = (name, sex) => `You are ${name}, a living creature on wild land, ${sex}. You have a body.
You know nothing of this land except what you have felt yourself and the instincts you were born with. Things here are strange, so do not trust how they look.`;

// Asked only right after someone spoke, so that keeping a word is a deliberate choice.
const LEARN = ', "learned": "something you just heard that you want to remember, at most 15 words, or empty"';
// Speaking and forming a view come up only while someone is there to be seen or was just heard.
const FORM = (company, heard) => `Answer with only one JSON object:
{"thought": "your private thought, at most 20 words"${company ? ', "say": "words spoken aloud, at most 20 words, or empty", "view": "what you now think of the other creature, at most 12 words, or empty"' : ''}${heard ? LEARN : ''}, "will_do": <number of your choice>}`;
const VERDICTS = ['good', 'bad', 'nothing'];
const clip = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const list = (title, items) => (items.length ? `${title}\n${items.map((s) => `- ${s}`).join('\n')}` : '');

// While a mushroom works, what was learned before it lets go: memories, instincts and opinions are
// missing from the prompt, all of them at first, then returning one by one as it wears off. Nothing
// is added and nothing is said about it; the creature simply meets the world with fewer expectations.
const weight = (key) => { let h = 2166136261; for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return 0.08 + ((h >>> 0) / 4294967296) * 0.84; };
export function fade(life, haze) {
  if (!haze) return life;
  const stays = (key) => haze < weight(key), only = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => stays(k)));
  return {
    ...life, felt: only(life.felt), seen: only(life.seen), views: only(life.views), words: stays('words') ? life.words : '',
    told: life.told.filter((t) => stays(t.text)), tales: life.tales.filter((t) => stays(t.text)), instincts: life.instincts.filter((i) => stays(i.about)),
  };
}

// A view belongs to whoever it speaks of by colour or name, and otherwise to the nearest.
export function about(view, around) {
  const named = around.filter((who) => new RegExp(`\\b${who.replace(/^the | creature$/g, '')}\\b`, 'i').test(view));
  const owners = named.length ? named : around.slice(0, 1);
  return owners.length ? Object.fromEntries(owners.map((who) => [who, view])) : null;
}

export class Mind {
  // memory: 'none' | 'life' (own experience) | 'lineage' (plus instincts from ancestors)
  constructor({ model, memory = 'lineage', seed = 1, call = {}, askWith = ask }) {
    Object.assign(this, { name: model, model, memory, seed, call, askWith, calls: 0, failures: 0 });
  }

  // Like taste aversion in animals: past feeling and instinct surface with the thing itself.
  // The mind still sees every option and is free to ignore the feeling.
  pull(option, life) {
    if (this.memory === 'none') return '';
    const felt = option.key && life.felt[option.key];
    if (felt) return ` (you remember: ${felt.felt})`;
    const seen = option.key && life.seen[option.key];
    const instinct = this.memory === 'lineage' && life.instincts.find((i) => i.about === option.key);
    return (seen ? ` (you saw: ${seen.felt})` : '') + (!instinct ? '' : instinct.urge === 'avoid' ? ' (instinct: dread, stay away)' : ' (instinct: this is good for you)');
  }

  company(world, life) { return !!life.heardFrom || world.others().some((b) => !b.dead && world.sees(world.me, b)); }

  prompt(world, options, whole) {
    const life = fade(whole, world.haze());
    const views = Object.entries(life.views).filter(([n]) => !life.seen[`how ${n} died`]).map(([n, v]) => `${n}: ${v}`);
    return [
      ...(this.memory === 'lineage' ? [list('Instincts you were born with:', life.instincts.map((i) => `${i.urge} ${i.about}`)), life.words && `Your parent's last words to you: "${life.words}"`, list('Passed down to you, true or not:', life.tales.map((t) => t.text))] : []),
      ...(this.memory !== 'none' ? [
        list('What you have felt in this life:', Object.values(life.felt).map((e) => `${e.key}: ${e.felt}`)),
        list('What you saw happen to another:', Object.values(life.seen).filter((e) => !life.felt[e.key]).map((e) => `${e.key}: ${e.felt}`)),
        list('What you were told, true or not:', life.told.map((t) => `${t.from}: ${t.text}`)),
        list('What you think of:', views),
        list('What happened lately, oldest first:', life.recent),
      ] : [list('Just now:', life.recent.filter((t) => / said: | struck you| gave you| snatched your/.test(t)).slice(-2))]),
      surroundings(world),
      `Your body: ${body(world)}`,
      `You can:\n${options.map((o, i) => `${i + 1}. ${o.label}${this.pull(o, life)}`).join('\n')}`,
      FORM(this.company(world, life), this.memory !== 'none' && life.heardFrom),
    ].filter(Boolean).join('\n\n');
  }

  async decide(world, nearestFirst, life) {
    const seed = this.seed * 1000 + ++this.calls;
    // Small models favour the first number, so the order must carry no meaning.
    const options = shuffle(nearestFirst, rng(seed));
    const offered = options.map((o) => o.label);
    const { me } = world;
    const company = this.company(world, life);
    // Ollama is held to this schema. It emits keys alphabetically, so "will_do" comes last.
    const text = { type: 'string', maxLength: 140 };
    const from = this.memory !== 'none' && life.heardFrom;
    const properties = { thought: text, ...(company ? { say: text, view: text } : {}), ...(from ? { learned: text } : {}), will_do: { type: 'integer', minimum: 1, maximum: options.length } };
    const user = this.prompt(world, options, life); // built now, before other creatures get their turn
    // Who is around, nearest first, as this creature calls them. Noted now: while the model thinks, the
    // world turns to the next creature and "others" would mean someone else's others.
    const around = world.others().filter((b) => !b.dead && world.sees(me, b)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)).map((b) => world.kin(b));
    const haze = world.haze();
    const started = Date.now();
    const trace = { haze, prompt: `${SELF(me.name, me.sex)}\n\n${user}` }; // kept for the record
    const onReply = (t) => { trace.reply = t; };
    const out = await this.askWith(this.model, SELF(me.name, me.sex), user, { ...this.call, onReply, seed, haze, tokens: isLocal(this.model) ? 320 : 1500, schema: { type: 'object', properties, required: Object.keys(properties) } });
    trace.ms = Date.now() - started; // includes any waiting for a rate limit
    const pick = out?.will_do;
    const option = options[Number(pick) - 1] || options.find((o) => o.label === pick);
    const view = clip(out?.view, 120);
    const kept = from ? clip(out?.learned, 120) : '';
    const learned = kept ? { from, text: kept } : null;
    const rest = { trace, offered, learned, thought: clip(out?.thought, 220), say: company ? clip(out?.say, 200) : '', views: view ? about(view, around) : null };
    if (option) return { ...rest, option };
    this.failures++; // counted and reported, never hidden
    return { trace, offered, thought: '(no clear thought)', option: options.find((o) => o.type === 'rest'), failed: true };
  }

  // Asked three times, the majority wins. The unrelated examples matter: without them the 2B
  // model reversed about 1 in 7 judgements, with them none in 51 (it only undervalues some).
  async judge(e) {
    const schema = { type: 'object', properties: { verdict: { type: 'string', enum: VERDICTS } }, required: ['verdict'] };
    const ask = `Examples:\n"The sun warmed your back and you felt at ease." -> good\n"A nettle stung you and your skin swelled." -> bad\n"You touched a stone. Nothing changed." -> nothing\n\n${e.from ? `You saw ${e.from} ${e.key}. What you saw` : `You remember ${e.key}. What you felt`}: "${e.felt}"\nWas it good for ${e.from ? 'the' : 'your'} body, bad for ${e.from ? 'the' : 'your'} body, or did it do nothing?`;
    const votes = [];
    for (let n = 0; n < 3; n++) {
      const out = await this.askWith(this.model, 'You are a living creature. You judge what your body felt.', ask, { ...this.call, seed: this.seed * 10 + n, tokens: 60, schema });
      if (VERDICTS.includes(out?.verdict)) votes.push(out.verdict);
      if (votes.length === 2 && votes[0] === votes[1]) break; // already decided
    }
    return VERDICTS.find((v) => votes.filter((x) => x === v).length >= 2) || (votes.length ? 'unsure' : null);
  }

  // At death the mind judges what it truly felt and what it saw others go through.
  // Tying instincts to real events keeps a model from inventing places and foods.
  async bequeath(life) {
    const { instincts, words } = life;
    const tales = life.told.slice(-3); // passed on as heard, true or not
    if (this.memory !== 'lineage') return { instincts, words, tales: [] };
    const felt = Object.values(life.felt);
    const seen = Object.values(life.seen).filter((e) => !life.felt[e.key] && !e.key.startsWith('how '));
    const events = [...felt, ...seen];
    const line = new Map(instincts.map((i) => [i.about, i]));
    const learn = (e, verdict) => {
      const old = line.get(e.key);
      if (!verdict || !['unsure', ...VERDICTS].includes(verdict)) this.failures++;
      else if (verdict === 'unsure') return;
      // Merely watching never overrules an ancestor's own experience.
      else if (e.from && old && !old.seen) return;
      else if (verdict === 'nothing') line.delete(e.key);
      else line.set(e.key, { about: e.key, urge: verdict === 'good' ? 'seek' : 'avoid', ...(e.from ? { seen: true } : {}) });
    };
    let last = words;
    if (isLocal(this.model)) {
      // A very small model mixes answers up when asked about everything at once.
      for (const e of events) learn(e, await this.judge(e));
    } else {
      const out = await this.askWith(this.model, `You were ${life.name}, a living creature. Your life has just ended.`, [
        list('What you felt, and what you saw another go through:', events.map((e, i) => `${i + 1}. ${e.from ? `you saw ${e.from} ` : ''}${e.key}: ${e.felt}`)),
        list('Deaths you saw:', Object.values(life.seen).filter((e) => e.key.startsWith('how ')).map((e) => e.felt)),
        list('What you were told, true or not:', life.told.map((t) => `${t.from}: ${t.text}`)),
        list('What you thought of:', Object.entries(life.views).map(([n, v]) => `${n}: ${v}`)),
        list('Your last moments:', life.recent.slice(-8)),
        words && `Your own parent's last words were: "${words}"`,
        `You died on day ${Math.ceil(life.days)}: ${life.ending || life.cause}.`,
        'Your child will be born on this same land. Judge each numbered thing by what it did to the body: "good", "bad" or "nothing". Then leave your child one piece of advice, only from what you truly lived.',
        'Answer with only one JSON object: {"judged": {"1": "good"}, "words": "at most 30 words"}',
      ].filter(Boolean).join('\n\n'), { ...this.call, seed: this.seed, tokens: 1500 });
      events.forEach((e, i) => learn(e, out?.judged?.[i + 1]));
      last = clip(out?.words, 260) || words;
    }
    return { instincts: [...line.values()], words: last, tales };
  }
}
