// Which server a model id reaches, and what is sent there. Uses throwaway servers, never a real model.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { ask, available, config } from '../src/llm.js';

async function fake(t, answer) {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    seen.push({ path: req.url, auth: req.headers.authorization, body: raw ? JSON.parse(raw) : null });
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answer(req.url)));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return { seen, url: `http://127.0.0.1:${server.address().port}/v1` };
}
const says = (text) => () => ({ choices: [{ message: { content: text } }] });

test('a colibri/ model goes to Colibri, without the key of the other service', async (t) => {
  const bird = await fake(t, says('Sure: {"ok": true}')), other = await fake(t, says('{"ok": false}'));
  Object.assign(config, { api: other.url, key: 'secret', colibri: bird.url });
  assert.deepEqual(await ask('colibri/qwen3-14b', 's', 'u', { tries: 1, tokens: 1500 }), { ok: true });
  assert.equal(other.seen.length, 0);
  const [{ path, auth, body }] = bird.seen;
  assert.equal(path, '/v1/chat/completions');
  assert.equal(auth, undefined);
  assert.equal(body.model, 'qwen3-14b');
  assert.equal(body.enable_thinking, false);
  assert.equal(body.max_tokens, 500);
  assert.equal(body.temperature, 0.7);
  await ask('colibri/qwen3-14b', 's', 'u', { tries: 1, tokens: 1500, haze: 1 });
  assert.equal(bird.seen[1].body.temperature, 1.4); // milder than elsewhere
  assert.equal('top_p' in bird.seen[1].body, false);
});

test('other models still reach the main service with its key and nothing extra', async (t) => {
  const main = await fake(t, says('{"ok": true}'));
  Object.assign(config, { api: main.url, key: 'secret', colibri: 'http://127.0.0.1:9/v1' });
  await ask('kr/some-model', 's', 'u', { tries: 1, tokens: 1500 });
  assert.equal(main.seen[0].auth, 'Bearer secret');
  assert.equal(main.seen[0].body.max_tokens, 1500);
  assert.equal('enable_thinking' in main.seen[0].body, false);
  await ask('kr/some-model', 's', 'u', { tries: 1, tokens: 1500, haze: 1 });
  assert.equal(main.seen[1].body.temperature, 1.5); // Colibri's limit does not reach the others
});

test('models served by Colibri are listed with their prefix', async (t) => {
  const bird = await fake(t, () => ({ data: [{ id: 'qwen3-14b' }] }));
  Object.assign(config, { api: 'http://127.0.0.1:9/v1', ollama: 'http://127.0.0.1:9', colibri: bird.url });
  assert.deepEqual(await available(), { remote: [], local: [], colibri: ['colibri/qwen3-14b'] });
});
