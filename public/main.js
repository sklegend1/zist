import { createResources } from '/resources.js';
import { createScene, PAINT, TINT } from '/scene.js';
import { doing, news } from '/news.js';
import * as voice from '/voice.js';

const $ = (id) => document.getElementById(id);
const num = (n) => Number(n).toLocaleString('en', { maximumFractionDigits: 1 });
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const KILLED = /^killed by (.+)$/;
const cause = (c) => (KILLED.test(c) ? c : CAUSE[c] || c);
const CAUSE = { 'bad water': 'salt water' };

const scene = createScene($('view'));
const resources = createResources($('resources'), $('tip'), PAINT);
let frame = null;

// ---------- Panel ----------
const BARS = [['energy', 'Energy', '#e6b450'], ['water', 'Water', '#58b7cf'], ['warmth', 'Warmth', '#f0834b'], ['health', 'Health', '#7fc08a'], ['dopamine', 'Dopamine', '#e7c1ff'], ['oxytocin', 'Oxytocin', '#ff9db5']];
const HINT = {
  dopamine: 'Answers what is better than expected: new things and places, firsts, food when hungry. A repeated pleasure does not raise it; monotony, disappointment and longing lower it.',
  oxytocin: 'Rises with the closeness and touch of someone trusted, and passes within hours. Less with a stranger, not at all with one who did harm. Being apart from a loved one takes it lower than ever.',
};
let cards = [], huds = [];
function makeCards(count) {
  // Over the island: what a player needs at a glance. Odd ones on the left, even ones on the right.
  huds = Array.from({ length: count }, (_, i) => {
    const box = el('section', 'hud'), name = el('b', 'name'), now = el('div', 'now'), bars = el('div', 'bars'), carry = el('div', 'carry'), feed = el('ul', 'feed'), mind = el('div', 'mind'), idea = el('p', 'idea');
    box.style.setProperty('--tint', TINT[i]);
    const fills = Object.fromEntries(BARS.map(([key, label, color]) => {
      const row = el('div', 'bar'), track = el('div', 'track'), fill = el('div', 'fill');
      fill.style.background = color;
      track.append(fill);
      row.append(el('span', '', label), track);
      if (HINT[key]) { row.title = HINT[key]; row.classList.add('mood'); }
      bars.append(row);
      return [key, { fill, row }];
    }));
    box.append(name, bars, carry, mind, now, idea, feed);
    return { box, name, mind, idea, now, fills, carry, feed, action: '', shown: '' };
  });
  $('left').replaceChildren(...huds.filter((_, i) => i % 2 === 0).map((h) => h.box));
  $('right').replaceChildren(...huds.filter((_, i) => i % 2 === 1).map((h) => h.box));
  // In the drawer: thoughts and memories.
  cards = Array.from({ length: count }, (_, i) => {
    const box = el('section', 'card');
    box.style.setProperty('--tint', TINT[i]);
    const name = el('h2', 'en'), thought = el('p', 'en thought'), view = el('p', 'en view'), more = el('details'), felt = el('ul');
    more.append(el('summary', '', 'Memories and instincts'), felt);
    box.append(name, thought, view, more);
    return { box, name, thought, view, felt };
  });
  $('cards').replaceChildren(...cards.map((c) => c.box));
}
// Around the creatures, anywhere freely, or through the eyes of one of them.
// Keys: 0 follows them, F is free, 1 to 4 are the creatures.
let views = [];
function makeViews(names) {
  if (scene.view() >= names.length) scene.setView(null);
  views = [[null, 'Island', 'Follow everyone (key 0)'], ['free', 'Free', 'Free camera (key F): right-drag or W A S D to move, double-click to fly to a spot, wheel to zoom'], ...names.map((n, k) => [k, n, `See through the eyes of ${n} (key ${k + 1})`])];
  $('views').replaceChildren(...views.map(([id, name, title]) => {
    const b = el('button', Number.isInteger(id) ? 'en' : '', name);
    b.type = 'button';
    b.title = title;
    if (Number.isInteger(id)) b.style.setProperty('--tint', TINT[id]);
    b.onclick = () => scene.setView(id);
    return b;
  }));
  showView();
}
function showView() {
  const now = scene.view();
  [...$('views').children].forEach((b, k) => b.setAttribute('aria-pressed', now === views[k][0]));
  huds.forEach((h, k) => h.box.classList.toggle('mine', k === now));
}
$('view').addEventListener('viewchange', showView);
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.code === 'KeyF') scene.setView('free');
  else if (/^[0-4]$/.test(e.key) && +e.key <= huds.length) scene.setView(+e.key ? +e.key - 1 : null);
});
let thinking = '';
function showNow() {
  frame?.beings.forEach((b, i) => {
    const h = huds[i];
    if (!h) return;
    const busy = !b.dead && thinking.includes(b.name);
    h.now.classList.toggle('thinking', busy);
    h.now.textContent = b.dead ? `Died: ${b.dead}` : busy ? 'Thinking' : h.action;
  });
}
function showBody() {
  const l = frame.light;
  $('when').textContent = `Day ${frame.day}, ${l < 0.12 ? 'morning' : l < 0.45 ? 'daytime' : l < 0.65 ? 'dusk' : 'night'}`;
  if (huds.length !== frame.beings.length) makeCards(frame.beings.length);
  frame.beings.forEach((b, i) => {
    const h = huds[i];
    for (const [key] of BARS) {
      const v = b.dead ? 0 : b[key];
      h.fills[key].fill.style.width = `${v}%`;
      h.fills[key].row.classList.toggle('low', !b.dead && v < 25 && !HINT[key]);
    }
    h.box.classList.toggle('dead', !!b.dead);
    h.box.classList.toggle('dream', !b.dead && b.haze > 0);
    h.mind.textContent = b.haze > 0 && !b.dead ? `Mushroom mind ${Math.round(b.haze * 100)}%` : '';
    cards[i].box.classList.toggle('dead', !!b.dead);
    h.name.textContent = cards[i].name.textContent = b.name;
    h.carry.textContent = `Food ${b.held}   Seeds ${b.seeds}   Sticks ${b.sticks}`;
  });
  showNow();
}
function showNews(log, names) {
  huds.forEach((h, i) => {
    const items = news(log, i, names);
    const key = JSON.stringify(items);
    if (key === h.shown) return;
    const first = h.shown === '';
    h.shown = key;
    h.feed.replaceChildren(...items.map((n, k) => {
      const li = el('li', `${n.mood}${k === 0 && !first ? ' fresh' : ''}`, n.text);
      if (n.count > 1) li.append(el('span', 'count', `×${n.count}`));
      return li;
    }));
  });
}
const pair = (title, text) => { const li = el('li', 'en'); li.append(el('b', '', title), el('span', '', text)); return li; };
function showPeople({ people, log }) {
  people.forEach((p, i) => {
    const c = cards[i];
    if (!c) return;
    c.thought.textContent = p.thought;
    if (huds[i].idea.textContent !== p.thought) huds[i].idea.textContent = p.thought;
    c.view.textContent = Object.entries(p.views).map(([n, v]) => `${n}: ${v}`).join(' ');
    const items = [...(p.words ? [pair("Parent's last words", p.words)] : []), ...(p.tales || []).map((t) => pair('Passed down', t.text)), ...p.instincts.map((x) => pair(x.about, `instinct: ${x.urge}${x.seen ? ' (parent only saw it)' : ''}`)), ...p.felt.map((f) => pair(f.key, f.felt)), ...(p.seen || []).map((f) => pair(`Saw: ${f.key}`, f.felt)), ...(p.told || []).map((t) => pair(`${t.from} told`, t.text))];
    c.felt.replaceChildren(...(items.length ? items : [el('li', 'empty', 'Nothing experienced yet.')]));
  });
  showNews(log, people.map((p) => p.name));
  $('log').replaceChildren(...(log.length ? log.map((e) => {
    const li = pair(`${people[e.who].name}${e.kind === 'say' ? ' says' : ''}: ${e.kind === 'died' ? 'died' : e.text}`, e.kind === 'died' ? e.text : e.detail);
    li.style.setProperty('--tint', TINT[e.who]);
    li.className = `en event ${e.kind}`;
    return li;
  }) : [el('li', 'empty', 'Nothing has happened yet.')]));
}
function showGenerations(all) {
  const recent = all.slice(-12);
  const top = Math.max(1, ...recent.flat().map((l) => l.days));
  $('lives').replaceChildren(...(recent.length ? recent.map((g) => {
    const group = el('div', 'gen');
    group.append(...g.map((l, i) => {
      const d = el('div');
      d.style.cssText = `height:${(l.days / top) * 100}%;background:${TINT[i]}`;
      d.title = `${l.name}: ${num(l.days)} days, ${cause(l.cause)}`;
      return d;
    }));
    return group;
  }) : [el('span', 'empty', 'The first generation is still alive.')]));
}
// Thinking and acting show under each creature; the banner is for what concerns everyone.
function showStatus(s) {
  thinking = s.kind === 'thinking' ? s.text : '';
  showNow();
  $('status').className = ['error', 'waiting'].includes(s.kind) ? s.kind : '';
  $('status').title = s.kind === 'waiting' ? s.text : '';
  $('status').textContent = { dying: 'This generation is over; its instincts are being passed on', waiting: s.until ? `The quota of ${s.text.split(':')[0]} is used up until about ${new Date(s.until).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}. Time stands still.` : s.text.endsWith('server is off') ? `${s.text.startsWith('ollama/') ? 'Ollama' : s.text.startsWith('colibri/') ? 'Colibri' : 'The model service'} is off. Start it to go on; time stands still.` : /401|authenticat|credential|no GitHub token|api key/i.test(s.text) ? 'The key or token for this model was refused. Correct it in Settings; time stands still.' : 'The model is not answering. Time stands still while it is tried again', error: `No mind available: ${s.text}` }[s.kind] || (control?.paused ? 'Paused' : '');
}

let control = null;
const source = new EventSource('/events');
const on = (type, fn) => source.addEventListener(type, (e) => fn(JSON.parse(e.data)));
let fresh = true;
on('scene', (s) => {
  fresh = true;
  $('title').textContent = `zist, generation ${s.number}`;
  scene.build(s);
  resources.build(s);
  makeCards(s.people.length);
  makeViews(s.people.map((p) => p.name));
  showPeople(s);
  showGenerations(s.generations);
});
on('frame', (f) => { frame = f; f.beings.forEach((b, i) => voice.setSex(i, b.sex)); scene.apply(f, fresh); resources.update(f); showBody(); fresh = false; });
on('people', showPeople);
on('status', showStatus);
on('decided', (d) => {
  if (huds[d.who]) { huds[d.who].action = doing(d.label); showNow(); }
  if (!d.say || !frame?.beings[d.who]) return;
  voice.speak(d.who, d.say);
  scene.say(d.who, d.say);
});
on('control', (c) => {
  control = c;
  $('pause').textContent = c.paused ? 'Resume' : 'Pause';
  if (c.paused) voice.hush();
  if (!$('status').className) $('status').textContent = c.paused ? 'Paused' : '';
  for (const b of document.querySelectorAll('.speed')) b.setAttribute('aria-pressed', Number(b.dataset.s) === c.speed);
});
source.onerror = () => { $('status').className = 'error'; $('status').textContent = 'Lost the server. Reconnecting…'; };

const post = (body) => fetch('/control', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
$('pause').onclick = () => post({ paused: !control.paused });
for (const b of document.querySelectorAll('.speed')) b.onclick = () => post({ speed: Number(b.dataset.s) });

// Starting over takes two clicks; the second must come within four seconds.
for (const b of document.querySelectorAll('[data-reset]')) {
  const label = b.textContent;
  let timer = null;
  const calm = () => { clearTimeout(timer); timer = null; b.textContent = label; b.classList.remove('sure'); };
  b.onclick = async () => {
    if (!timer) { b.textContent = 'Sure? Click again'; b.classList.add('sure'); timer = setTimeout(calm, 4000); return; }
    calm();
    const r = await fetch('/api/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ what: b.dataset.reset }) }).catch(() => null);
    if (!r?.ok) { b.textContent = 'Did not work'; setTimeout(calm, 2000); }
  };
}

// Browsers stay silent until the page is clicked once, so say so on the button.
function showSound() {
  const ready = navigator.userActivation?.hasBeenActive ?? true;
  $('sound').hidden = !voice.available();
  $('sound').setAttribute('aria-pressed', voice.isOn());
  $('sound').textContent = !voice.isOn() ? 'Voices: off' : voice.isMute() ? 'Voices: need Chrome' : ready ? 'Voices: on' : 'Voices: click once';
}
$('sound').onclick = () => { voice.setOn(!(voice.isOn() && $('sound').dataset.ready)); $('sound').dataset.ready = '1'; showSound(); };
document.addEventListener('pointerdown', (e) => { if (e.target !== $('sound')) $('sound').dataset.ready = '1'; setTimeout(showSound); });
// Thoughts under each creature's action can be hidden; the choice is remembered. Key: T.
function setThoughts(on) {
  document.body.classList.toggle('no-thoughts', !on);
  $('thoughts').setAttribute('aria-pressed', on);
  try { localStorage.setItem('thoughts', on ? 'on' : 'off'); } catch { /* private window */ }
}
const thoughtsOn = () => !document.body.classList.contains('no-thoughts');
$('thoughts').onclick = () => setThoughts(!thoughtsOn());
addEventListener('keydown', (e) => { if (e.code === 'KeyT' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) setThoughts(!thoughtsOn()); });
let saved = null;
try { saved = localStorage.getItem('thoughts'); } catch { /* private window */ }
setThoughts(saved !== 'off');

// The drawer starts closed and remembers how it was left.
const remember = (v) => { try { if (v === undefined) return localStorage.getItem('drawer'); localStorage.setItem('drawer', v); } catch { /* private window */ } return v; };
function setDrawer(open) {
  document.body.classList.toggle('open', open);
  $('drawer').inert = !open;
  $('more').setAttribute('aria-expanded', open);
  $('more').textContent = open ? 'Hide details' : 'Details';
  remember(open ? 'open' : 'closed');
  dispatchEvent(new Event('resize')); // an open tip would point at the wrong place
}
$('more').onclick = () => setDrawer(!document.body.classList.contains('open'));
addEventListener('keydown', (e) => { if (e.key === 'Escape') setDrawer(false); });
setDrawer(remember() === 'open');
addEventListener('pagehide', voice.hush);
addEventListener('voicechange', showSound);
showSound();

window.zist = scene; // for looking at drawing statistics in the console
