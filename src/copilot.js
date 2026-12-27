// GitHub Copilot through GitHub's own SDK, signed in with the user's token.
// Each thought is one bare question: no tools, no files, no memory, no Copilot instructions.
// The SDK is loaded only when a creature really uses a "copilot/..." model.
import { mkdirSync } from 'node:fs';
import { home } from './paths.js';

const HOME = home('data/copilot/');
let running = null; // { token, client } once started

async function client(token) {
  if (running?.token === token) return running.client;
  await stop();
  const { CopilotClient } = await import('@github/copilot-sdk').catch(() => { throw new Error('the Copilot SDK is not installed; it comes with the source version (npm install)'); });
  mkdirSync(HOME, { recursive: true });
  const env = { ...process.env };
  // Only the token given in the settings counts, never one that happens to lie around.
  for (const k of ['GH_TOKEN', 'GITHUB_TOKEN', 'COPILOT_GITHUB_TOKEN', 'ZIST_KEY']) delete env[k];
  const c = new CopilotClient({ mode: 'empty', baseDirectory: HOME, workingDirectory: HOME, gitHubToken: token, useLoggedInUser: false, logLevel: 'error', env });
  const starting = c.start().then(() => c);
  running = { token, client: starting };
  try { return await starting; } catch (e) { running = null; throw e; }
}
export async function stop() {
  const old = running;
  running = null;
  if (old) await old.client.then((c) => c.stop()).catch(() => {});
}

export async function think(token, model, system, user) {
  if (!token) throw Object.assign(new Error('no GitHub token in the settings'), { status: 401 });
  const c = await client(token);
  const session = await c.createSession({
    model, availableTools: [], systemMessage: { mode: 'replace', content: system },
    infiniteSessions: { enabled: false }, enableSessionTelemetry: false, skipCustomInstructions: true, onPermissionRequest: () => ({ kind: 'reject' }),
  });
  try {
    const answer = await session.sendAndWait({ prompt: user }, 60000);
    return answer?.data?.content || '';
  } finally {
    await session.disconnect().catch(() => {});
    await c.deleteSession(session.sessionId).catch(() => {});
  }
}

// Whether the token works, and the models it opens with their cost relative to the base rate.
export async function status(token) {
  if (!token) return { ok: false, error: '', models: [] };
  try {
    const c = await client(token), auth = await c.getAuthStatus();
    if (!auth.isAuthenticated) return { ok: false, error: auth.statusMessage || 'token not accepted', models: [] };
    const models = (await c.listModels()).filter((m) => m.policy?.state !== 'disabled').map((m) => ({ id: `copilot/${m.id}`, cost: m.billing?.multiplier ?? null }));
    return { ok: true, login: auth.login || '', models };
  } catch (e) {
    return { ok: false, error: e.message, models: [] };
  }
}
