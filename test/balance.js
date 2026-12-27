import assert from 'node:assert/strict';
import test from 'node:test';
import { RandomAgent, RulesAgent } from '../src/agents.js';
import { generation } from '../src/life.js';

const days = async (Agent, count) => {
  const out = [];
  for (let seed = 1; seed <= 10; seed++) for (let n = 0; n < 2; n++) {
    const minds = Array.from({ length: count }, (_, i) => new Agent(seed * 10 + n + i * 500));
    out.push(...(await generation({ seed, number: n, minds })).map((l) => l.days));
  }
  return out.reduce((a, b) => a + b) / out.length;
};

export const check = (count) => test(`good decisions matter with ${count} on the land`, async () => {
  const [random, rules] = [await days(RandomAgent, count), await days(RulesAgent, count)];
  console.log(`count ${count}: random ${random.toFixed(2)}, rules ${rules.toFixed(2)}`);
  assert.ok(rules > random * 2, `rules ${rules} vs random ${random}`);
});
