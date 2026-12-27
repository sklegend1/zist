import assert from 'node:assert/strict';
import test from 'node:test';
import { generation } from '../src/life.js';
import { Mind } from '../src/mind.js';
import { open, recorder, trim } from '../src/store.js';

async function play(db, number) {
  let n = 0;
  const askWith = async (m, s, u, o) => { o.onReply('RAW'); return { thought: 'hm', say: 'hello', view: 'fine', will_do: (n++ % 5) + 1 }; };
  const minds = ['a', 'b'].map((model) => new Mind({ model, askWith }));
  const rec = recorder(db, { seed: 2, number, minds: ['a', 'b'], source: 'test' });
  const lives = await generation({ seed: 2, number, minds, maxDays: 1, hooks: { decided: rec.decided, acted: rec.acted, died: rec.died } });
  rec.ended(lives, ['a', 'b']);
  return lives;
}

test('every decision is recorded with its prompt, reply, body and result', async () => {
  const db = open(':memory:');
  const lives = await play(db, 0);
  const all = db.prepare('SELECT * FROM turns').all();
  assert.equal(all.length, lives[0].decisions + lives[1].decisions);
  const t = all[0];
  assert.ok(t.prompt.includes('You are Ash') && t.reply === 'RAW' && t.thought === 'hm' && t.water > 0 && t.result);
  assert.ok(JSON.parse(t.options).includes(t.action));
  assert.equal(db.prepare('SELECT count(*) n FROM lives').get().n, 2);
  assert.ok(db.prepare('SELECT ended FROM generations').get().ended);
});

test('over the size limit only old bulky text is dropped', async () => {
  const db = open(':memory:');
  await play(db, 0);
  await play(db, 1);
  const count = db.prepare('SELECT count(*) n FROM turns').get().n;
  trim(db, 0);
  const left = (gen) => db.prepare('SELECT count(prompt) p, count(thought) t FROM turns WHERE gen = ?').get(gen);
  assert.equal(left(1).p, 0);
  assert.ok(left(1).t > 0 && left(2).p > 0);
  assert.equal(db.prepare('SELECT count(*) n FROM turns').get().n, count);
});
