// Talks to a model: any OpenAI-compatible server or local Ollama.
// Model ids starting with "ollama/" go to Ollama, "colibri/" to Colibri, "copilot/" to GitHub
// Copilot, the rest to ZIST_API.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { think } from './copilot.js';
import { home } from './paths.js';

const env = home('.env');
if (existsSync(env)) process.loadEnvFile(env);
export const config = {
  api: process.env.ZIST_API || 'http://localhost:11434/v1',
  key: process.env.ZIST_KEY || '',
  ollama: process.env.ZIST_OLLAMA || 'http://127.0.0.1:11434',
  colibri: process.env.ZIST_COLIBRI || 'http://127.0.0.1:8000/v1',
  github: process.env.ZIST_GITHUB || '',
};
const NAMES = { api: 'ZIST_API', key: 'ZIST_KEY', ollama: 'ZIST_OLLAMA', colibri: 'ZIST_COLIBRI', github: 'ZIST_GITHUB' };
// Changes take effect at once and are written to .env, leaving its other lines alone.
export function configure(changes) {
  Object.assign(config, changes);
  let lines = existsSync(env) ? readFileSync(env, 'utf8').split(/\r?\n/) : [];
  for (const [k, v] of Object.entries(changes)) {
    lines = lines.filter((l) => !l.startsWith(`${NAMES[k]}=`));
    lines.push(`${NAMES[k]}='${v}'`);
  }
  writeFileSync(env, `${lines.filter(Boolean).join('\n')}\n`);
}
// Every model the three servers offer right now; a server that is off simply adds none.
export async function available() {
  const get = async (url, headers) => { try { return await (await fetch(url, { headers, signal: AbortSignal.timeout(8000) })).json(); } catch { return {}; } };
  const [a, o, c] = await Promise.all([get(`${config.api}/models`, { authorization: `Bearer ${config.key}` }), get(`${config.ollama}/api/tags`), get(`${config.colibri}/models`)]);
  return { remote: (a.data || []).map((m) => m.id), local: (o.models || []).map((m) => `ollama/${m.name}`), colibri: (c.data || []).map((m) => `colibri/${m.id}`) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const isLocal = (model) => model.startsWith('ollama/');

// Ollama keeps every past prompt in RAM (up to 8 GB). Unloading now and then frees it.
let sinceLoad = 0;
async function ollama(model, system, user, { schema, seed, tokens, haze = 0 }) {
  model = model.slice(7);
  const post = (path, body) => fetch(config.ollama + path, { method: 'POST', signal: AbortSignal.timeout(120000), body: JSON.stringify({ model, ...body }) });
  if (++sinceLoad > 30) { sinceLoad = 0; await (await post('/api/generate', { keep_alive: 0 })).arrayBuffer(); }
  const res = await post('/api/chat', {
    stream: false, think: false, keep_alive: '5m', format: schema,
    options: { num_ctx: 4096, num_predict: tokens, seed, temperature: heat(haze, 0.6), ...(haze ? { top_k: 0, top_p: 1 } : {}) },
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  });
  const j = await res.json();
  if (!res.ok) throw Object.assign(new Error(j.error || `HTTP ${res.status}`), { status: res.status });
  return j.message.content;
}

// Ollama normally drops unlikely words before temperature can matter: with that filter on, even
// temperature 2 left gemma3:4b almost unchanged. So the filter is lifted along with the heat.
// All that a mushroom does: the model samples at a higher temperature. `haze` runs from 0 to 1.
export const HOTTEST = 1.5;
export const heat = (haze, calm, hottest = HOTTEST) => +(calm + (hottest - calm) * haze).toFixed(2);

// Colibri speaks the OpenAI way on this computer. It may stream a model bigger than the graphics
// card from RAM, so it gets far longer to answer, and a reply that runs on is cut short.
// Nothing holds its replies to JSON, so its mushroom is milder than elsewhere: at 1.5 with the filter
// on unlikely words lifted, a 4B gave 2 usable replies in 8; at 1.4 with Colibri's own filter
// (top_p 0.9) 14 in 16, and still talked strangely.
// It cannot force JSON (its response_format only drafts), so the prompt alone asks for it.
const COLIBRI_HOTTEST = 1.4;
const colibri = (model, system, user, opts) => remote(model.slice(8), system, user, {
  ...opts, tokens: Math.min(opts.tokens, 500), api: config.colibri, key: '', patience: 280000, hottest: COLIBRI_HOTTEST, extra: { enable_thinking: false },
});

async function remote(model, system, user, { tokens, haze = 0, api = config.api, key = config.key, patience = 40000, hottest = HOTTEST, extra: more = {} }) {
  const temperature = heat(haze, 0.7, hottest);
  const send = (extra) => fetch(`${api}/chat/completions`, {
    method: 'POST', signal: AbortSignal.timeout(patience),
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ model, stream: false, max_tokens: tokens, ...more, ...extra, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  let res = await send({ temperature });
  // Some services refuse a temperature above 1; the mushroom then does what they allow.
  if (res.status === 400 && temperature > 1) res = await send({ temperature: 1 });
  const text = await res.text();
  let j = null;
  try { j = JSON.parse(text); } catch { /* reported below */ }
  if (!res.ok || !j?.choices) throw Object.assign(new Error(j?.error?.message || `HTTP ${res.status}`), { status: res.ok ? 502 : res.status, retryAfter: Number(res.headers.get('retry-after')) || 0 });
  return j.choices[0]?.message?.content || '';
}

// Finds the last complete {...} in a reply, ignoring prose or code fences around it.
export function parse(text) {
  for (let end = text.lastIndexOf('}'); end >= 0; end = text.lastIndexOf('}', end - 1)) {
    for (let at = text.indexOf('{'); at >= 0 && at < end; at = text.indexOf('{', at + 1)) {
      try { return JSON.parse(text.slice(at, end + 1)); } catch { /* try the next brace */ }
    }
  }
  return null;
}

// Free models are rate limited, so failures wait and retry. The world is frozen meanwhile.
// Never falls back to another model: that would quietly change who is playing.
export async function ask(model, system, user, { tries = 6, onTrouble, onReply, stopped = () => false, ...opts }) {
  for (let n = 1; ; n++) {
    try {
      // Copilot has no setting for temperature, so there a mushroom only loosens memory.
      const reply = model.startsWith('copilot/') ? await think(config.github, model.slice(8), system, user) : await (isLocal(model) ? ollama : model.startsWith('colibri/') ? colibri : remote)(model, system, user, opts);
      onReply?.(reply);
      return parse(reply);
    } catch (e) {
      if (e.cause?.code === 'ECONNREFUSED') e.message = 'server is off';
      if (n >= tries || stopped() || (tries !== Infinity && [401, 403].includes(e.status))) throw new Error(`${model}: ${e.message}`);
      // A long wait means the daily quota is spent: say until when, and check only once a minute.
      const long = e.retryAfter > 60;
      onTrouble?.(`${model}: ${e.message}`, long ? Date.now() + e.retryAfter * 1000 : null);
      const until = Date.now() + (long ? 60000 : Math.min(15000, 1000 * 2 ** n));
      while (Date.now() < until && !stopped()) await sleep(200);
    }
  }
}
