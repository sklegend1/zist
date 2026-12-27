// Runs the lineage live and streams it to the browser. Local only.
import { createHash, randomInt } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { basename } from 'node:path';
import { makeMind } from './agents.js';
import { schedule } from '../public/poses.js';
import { status as copilotStatus } from './copilot.js';
import { generation } from './life.js';
import { ask, available, config, configure } from './llm.js';
import { has, home as root, HOME, PACKED, read } from './paths.js';
import { open, recorder } from './store.js';
import { DAY, EAST, NAMES, SEX, SIZE, WATERS, WIDTH } from './world.js';

const PORT = Number(process.env.PORT || 5173);
const FILES = {
  '/': ['public/index.html', 'text/html; charset=utf-8'],
  '/settings': ['public/settings.html', 'text/html; charset=utf-8'],
  '/three.module.js': ['node_modules/three/build/three.module.js', 'text/javascript'],
  '/three.core.js': ['node_modules/three/build/three.core.js', 'text/javascript'],
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const validSexes = (x) => Array.isArray(x) && x.length === NAMES.length && x.every((v) => ['female', 'male'].includes(v));
// One Latin word each, all different: the models think in English and must be able to say it.
const TAKEN = /^(the|you|other|creature|body|dead|fire|shelter|pool|hollow|bridge|stick|sticks|seed|sandy|blue|pink|green|beast|meat)$/i;
const validNames = (x) => Array.isArray(x) && x.length === NAMES.length && x.every((v) => typeof v === 'string' && /^[A-Z][a-z]{1,14}$/.test(v) && !TAKEN.test(v)) && new Set(x).size === x.length;
const viewers = new Set();
const db = open();
const state = { seed: Number(process.env.ZIST_SEED || 2), minds: (process.env.ZIST_MINDS || 'rules,rules').split(',').slice(0, 4), sexes: [...SEX], names: [...NAMES], paused: process.argv.includes('--paused'), speed: 1 };
// The last choices made on the page survive a restart, unless set by the environment.
const SETTINGS = root('data/settings.json');
if (existsSync(SETTINGS)) {
  const old = JSON.parse(readFileSync(SETTINGS, 'utf8'));
  if (!process.env.ZIST_SEED) state.seed = old.seed;
  if (!process.env.ZIST_MINDS) state.minds = old.minds;
  state.speed = old.speed;
  if (validSexes(old.sexes)) state.sexes = old.sexes;
  if (validNames(old.names)) state.names = old.names;
}
const remember = () => writeFileSync(SETTINGS, JSON.stringify({ seed: state.seed, minds: state.minds, sexes: state.sexes, names: state.names, speed: state.speed }));
let run = 0; // bumping this ends the current lineage
let scene = null, latest = null, status = null;

const send = (type, data) => { const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`; for (const v of viewers) v.write(msg); };
const file = () => root(`data/island4-${state.seed}-${createHash('sha1').update(state.minds.join()).digest('hex').slice(0, 8)}.json`);
const load = () => (existsSync(file()) ? JSON.parse(readFileSync(file(), 'utf8')) : { minds: state.minds, inherited: [], generations: [] });
const setStatus = (kind, text = '', until = null) => { status = { kind, text, until }; send('status', status); };

const snapshot = (w) => ({
  tick: w.tick, light: w.light, day: w.day, fires: w.fires, tired: [...w.tired].filter(([, until]) => until > w.tick).map(([k]) => k), shelters: w.shelters,
  gone: w.things.filter((t) => t.planter === undefined && t.ready > w.tick).map((t) => t.id),
  crops: w.things.filter((t) => t.planter !== undefined).map((t) => ({ id: t.id, species: t.species, x: t.x, z: t.z, planter: t.planter, left: t.left, grown: Math.min(1, (w.tick - t.since) / Math.max(1, t.ready - t.since)) })),
  beasts: w.beasts.list.map((a) => ({ id: a.id, kind: a.kind.id, x: a.x, z: a.z, doing: a.doing, prey: a.prey?.i })), carcasses: w.beasts.carcasses.map((c) => ({ id: c.id, kind: c.kind.id, x: c.x, z: c.z })),
  beings: w.beings.map((b) => ({ name: b.name, x: b.x, z: b.z, energy: b.energy, water: b.water, warmth: b.warmth, health: b.health, dopamine: b.dopamine, oxytocin: b.oxytocin, held: b.held.length, seeds: b.seeds.length, sticks: b.sticks, doing: b.doing, turns: b.turns, at: b.at, using: b.using, sex: b.sex, dead: b.dead, haze: w.haze(b) })),
});

async function lineage(id) {
  const stopped = () => id !== run;
  const past = load();
  const minds = [...state.minds];
  const hold = async () => { while (state.paused && !stopped()) await sleep(100); };
  while (!stopped()) {
    const number = past.generations.length;
    const log = []; // only what the page shows; everything goes to the database
    const record = recorder(db, { seed: state.seed, number, minds, source: 'viewer' });
    const call = { tries: Infinity, stopped, onTrouble: (t, until) => { if (!stopped()) setStatus('waiting', t, until); } };
    const agents = await Promise.all(minds.map((m, i) => makeMind(m, state.seed * 100 + number * 10 + i, call)));
    const people = (w, lives) => lives.map((l, i) => w.beings[i]).map((b, i) => [b, lives[i], (o) => JSON.parse(w.named(JSON.stringify(o), b))]).map(([, l, named], i) => ({ name: l.name, mind: minds[i], thought: l.thought, said: l.said, views: named(l.views), felt: named(Object.values(l.felt)), instincts: named(l.instincts), words: l.words, tales: l.tales, seen: named(Object.values(l.seen).filter((e) => !l.felt[e.key])), told: named(l.told) }));
    const refresh = (w, lives) => { latest = snapshot(w); Object.assign(scene, { people: people(w, lives), log }); };
    // People see names; the creatures never do.
    const event = (w, b, kind, text, detail = '') => { log.unshift({ day: w.day, who: b.i, kind, text: kind === 'say' ? text : w.named(text, b), detail: w.named(detail, b) }); if (log.length > 80) log.pop(); };
    const lives = await generation({
      seed: state.seed, number, minds: agents, inherited: past.inherited, stopped, sexes: state.sexes, names: state.names, luck: randomInt(2 ** 32), // new birthplaces every time, also on a restart
      hooks: {
        born: (w, l) => {
          scene = {
            seed: state.seed, size: SIZE, width: WIDTH, east: EAST, beasts: w.beasts.kinds.map(({ name, coat, size, wild, bite }) => ({ name, coat, size, wild, bite })), bridge: w.bridge, heights: w.h, tiles: w.tiles, number: number + 1, generations: past.generations,
            things: w.things.map(({ id: i, kind, species, x, z, far }) => ({ id: i, kind, species, x, z, far })),
            // Effects are for the page's guide only; prompts are built elsewhere and never hold them.
            species: w.species.map(({ name, color, form, far, effect: { kind, energy, water, health, warmth } }) => ({ name, color, form, far, effect: { kind, energy, water, health, warmth } })), waters: WATERS, hollows: w.hollows,
          };
          refresh(w, l);
          send('scene', scene); send('frame', latest);
        },
        happened: (w, l, b, e) => { record.event(w.tick, b.name, e.kind, e.text); event(w, b, e.kind, e.text); },
        thinking: async (w, l, idle) => { await hold(); if (!stopped()) setStatus('thinking', idle.map((b) => b.name).join(', ')); },
        decided: (w, l, b, c) => {
          setStatus('acting');
          record.decided(w, l, b, c);
          if (c.heard.length) event(w, b, 'say', c.say);
          refresh(w, l);
          send('decided', { who: b.i, thought: c.thought, say: c.heard.length ? c.say : '', label: w.named(c.option.label, b) });
          send('people', { people: scene.people, log });
        },
        acted: (w, l, b, c, text) => {
          record.acted(w, l, b, c, text);
          event(w, b, c.failed ? 'failed' : c.option.type, c.option.label, text);
          refresh(w, l);
          send('people', { people: scene.people, log });
        },
        tick: async (w, l) => {
          refresh(w, l);
          // The world waits while two of them are busy with each other, so the page can show both sides.
          const { list, wait } = schedule(w.duets.splice(0)), speed = state.speed;
          send('frame', { ...latest, duets: list, speed });
          await sleep((220 + Math.min(wait, 5) * 1000) / speed);
          await hold();
        },
        died: (w, l, b) => { record.died(w, l, b); event(w, b, 'died', b.dead); refresh(w, l); send('frame', latest); send('people', { people: scene.people, log }); },
      },
    });
    if (!lives) return;
    setStatus('dying');
    const next = await Promise.all(agents.map((a, i) => (a.bequeath ? a.bequeath(lives[i]) : { instincts: [], words: '' })));
    record.ended(lives, minds, agents.map((a) => a.failures), next);
    if (stopped()) return;
    past.inherited = next;
    past.generations.push(lives.map((l, i) => ({ name: l.name, days: +l.days.toFixed(2), cause: l.cause, decisions: l.decisions, failures: agents[i].failures || 0, views: l.views })));
    writeFileSync(file(), JSON.stringify(past, null, 1));
    await sleep(4000);
  }
}

async function keepRunning(id) {
  while (id === run) {
    try { await lineage(id); } catch (e) {
      if (id !== run) return;
      console.error(e);
      setStatus('error', e.message);
      await sleep(8000);
    }
  }
}
const restart = () => { run++; keepRunning(run); };

// Both resets keep a copy in data/backup and leave the log database untouched.
function reset(what) {
  const path = file();
  if (existsSync(path)) {
    mkdirSync(root('data/backup'), { recursive: true });
    copyFileSync(path, root(`data/backup/${Date.now()}-${basename(path)}`));
    if (what === 'generations') rmSync(path);
    else writeFileSync(path, JSON.stringify({ ...load(), inherited: [] }, null, 1));
  }
  restart();
}

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
// Checks everything first and returns a problem in words, or applies all of it.
function applySettings(b) {
  const next = {};
  for (const k of ['api', 'ollama', 'colibri']) if (typeof b[k] === 'string' && b[k].trim()) {
    const url = URL.canParse(b[k].trim()) ? new URL(b[k].trim()) : null;
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || /['\s]/.test(url.href)) return `Not a valid URL: ${b[k]}`;
    next[k] = url.href.replace(/\/+$/, '');
  }
  for (const k of ['key', 'github']) if (typeof b[k] === 'string' && b[k].trim()) {
    if (!/^[\x21-\x7e]{1,500}$/.test(b[k].trim()) || b[k].includes("'")) return 'The key contains an invalid character.';
    next[k] = b[k].trim();
  }
  if (next.github?.startsWith('ghp_')) return 'Copilot does not accept classic tokens (ghp_). Create a fine-grained one.';
  if (b.forgetGithub === true) next.github = '';
  // Never hand the old key to a new outside server by accident.
  if (next.api && new URL(next.api).origin !== new URL(config.api).origin && !next.key && config.key && !LOCAL.test(new URL(next.api).hostname)) return 'Enter the key of the new service together with its URL.';
  if (b.minds !== undefined && !validMinds(b.minds)) return 'One of the model names is not valid.';
  if (b.sexes !== undefined && !validSexes(b.sexes)) return 'The sexes are not valid.';
  if (b.names !== undefined && !validNames(b.names)) return 'Each name must be one English word of 2 to 15 letters, all different, and not a word like Fire that means something on the island.';
  if (b.seed !== undefined && !(Number.isInteger(b.seed) && b.seed > 0 && b.seed < 1e6)) return 'The world must be a number from 1 to 999999.';
  const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== config[k]));
  if (Object.keys(changed).length) configure(changed); // used from the very next thought on
  const minds = b.minds || state.minds, seed = b.seed || state.seed, sexes = b.sexes || state.sexes, names = b.names || state.names;
  // Changing the sex or name of someone who is not on the island needs no new start.
  const others = sexes.slice(0, minds.length).join() !== state.sexes.slice(0, minds.length).join() || names.slice(0, minds.length).join() !== state.names.slice(0, minds.length).join();
  Object.assign(state, { sexes, names });
  if (seed !== state.seed || minds.join() !== state.minds.join() || others) { Object.assign(state, { seed, minds }); restart(); }
  remember();
  return null;
}
// The key itself never leaves the server.
const settings = () => ({ seed: state.seed, minds: state.minds, api: config.api, ollama: config.ollama, colibri: config.colibri, keyHint: config.key ? `…${config.key.slice(-4)}` : '', names: state.names, githubHint: config.github ? `…${config.github.slice(-4)}` : '', sexes: state.sexes, generations: load().generations.length, inherited: load().inherited.some((x) => x.instincts?.length || x.words || x.tales?.length) });
const readJson = async (req) => {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 5000) throw new Error('too long'); }
  return JSON.parse(raw);
};

const validMinds = (m) => Array.isArray(m) && m.length >= 1 && m.length <= 4 && m.every((x) => typeof x === 'string' && /^[\w./:@#-]{1,140}$/.test(x));
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  // Only this computer's own pages may talk to this server, whatever name they use for it.
  if (!URL.canParse(`http://${req.headers.host}`) || !LOCAL.test(new URL(`http://${req.headers.host}`).hostname)) return res.writeHead(403).end();
  const json = (code, data) => res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(data));
  if (path === '/api/settings' && req.method === 'GET') return json(200, settings());
  if (path === '/api/models') return json(200, await available());
  if (path === '/api/copilot') return json(200, await copilotStatus(config.github));
  if (path.startsWith('/api/') && req.method === 'POST' && req.headers['content-type'] === 'application/json') {
    let b;
    try { b = await readJson(req); } catch { return json(400, { error: 'The request could not be read.' }); }
    if (path === '/api/settings') { const error = applySettings(b); return error ? json(400, { error }) : json(200, settings()); }
    if (path === '/api/reset' && ['generations', 'memories', 'round'].includes(b.what)) { if (b.what === 'round') restart(); else reset(b.what); return json(200, settings()); }
    if (path === '/api/test' && validMinds([b.model])) {
      const started = Date.now();
      try {
        const out = await ask(b.model.split('#')[0], 'Answer only with JSON.', 'Reply with exactly {"ok": true}', { tries: 1, tokens: 400, schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] } });
        return json(200, { ok: !!out, ms: Date.now() - started, error: out ? '' : 'It answered, but not in a readable form.' });
      } catch (e) { return json(200, { ok: false, ms: Date.now() - started, error: e.message }); }
    }
    return json(400, { error: 'Unknown request.' });
  }
  if (path === '/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    viewers.add(res);
    req.on('close', () => viewers.delete(res));
    const hello = (t, d) => d && res.write(`event: ${t}\ndata: ${JSON.stringify(d)}\n\n`);
    hello('control', state); hello('scene', scene); hello('frame', latest); hello('status', status);
    return;
  }
  // Requiring JSON makes other websites' requests fail the browser's preflight.
  if (path === '/control' && req.method === 'POST' && req.headers['content-type'] === 'application/json') {
    try {
      const b = await readJson(req);
      if (typeof b.paused === 'boolean') state.paused = b.paused;
      if ([1, 3, 10].includes(b.speed)) state.speed = b.speed;
      remember();
      send('control', state);
      res.writeHead(204).end();
    } catch { res.writeHead(400).end(); }
    return;
  }
  // Page scripts are found by name, so a new one needs no restart.
  const file = FILES[path] || (/^\/[\w-]+\.js$/.test(path) && has(`public${path}`) ? [`public${path}`, 'text/javascript'] : null);
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': file[1], 'cache-control': 'no-cache' });
  read(file[0]).pipe(res);
});

// The ready-made program opens the page itself and has no terminal habits to rely on.
function show(url) {
  if (!PACKED || process.argv.includes('--no-open')) return;
  const [cmd, ...args] = { win32: ['rundll32', 'url.dll,FileProtocolHandler', url], darwin: ['open', url] }[process.platform] || ['xdg-open', url];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
let port = PORT;
server.on('error', async (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  const url = `http://localhost:${port}`;
  const same = await fetch(`${url}/api/settings`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()).then((s) => 'minds' in s && 'seed' in s).catch(() => false);
  if (same) { console.log(`zist is already running: ${url}`); show(url); setTimeout(() => process.exit(), 1500); return; }
  if (process.env.PORT || port > PORT + 20) { console.error(`Port ${port} is taken by another program. Set PORT to a free one.`); process.exit(1); }
  server.listen(++port, '127.0.0.1');
});
server.on('listening', () => {
  const url = `http://localhost:${port}`;
  console.log(`zist: ${url}  (minds: ${state.minds.join(' + ')})`);
  if (PACKED) console.log(`Everything is kept in ${HOME}\nClose this window to stop.`);
  show(url);
  restart();
});
server.listen(port, '127.0.0.1');
