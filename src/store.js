// Permanent record of every generation in SQLite (built into Node, nothing to install).
// turns: one row per decision, with the exact prompt, the options offered and the raw reply.
import { DatabaseSync } from 'node:sqlite';
import { home } from './paths.js';

const DEFAULT = process.env.ZIST_DB || home('data/zist.db');
const LIMIT_MB = Number(process.env.ZIST_LOG_MB || 500);

export function open(path = DEFAULT) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS generations (id INTEGER PRIMARY KEY, started TEXT, ended TEXT, source TEXT, seed INTEGER, number INTEGER, minds TEXT);
    CREATE TABLE IF NOT EXISTS turns (id INTEGER PRIMARY KEY, gen INTEGER REFERENCES generations(id), tick INTEGER, who TEXT, x INTEGER, z INTEGER,
      energy REAL, water REAL, warmth REAL, health REAL, thought TEXT, say TEXT, heard TEXT, views TEXT,
      action TEXT, type TEXT, result TEXT, failed INTEGER, ms INTEGER, options TEXT, prompt TEXT, reply TEXT);
    CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, gen INTEGER REFERENCES generations(id), tick INTEGER, who TEXT, kind TEXT, text TEXT, detail TEXT);
    CREATE TABLE IF NOT EXISTS lives (gen INTEGER REFERENCES generations(id), who TEXT, mind TEXT, days REAL, cause TEXT, decisions INTEGER, failures INTEGER, felt TEXT, born_with TEXT, left_behind TEXT, PRIMARY KEY (gen, who));
    CREATE INDEX IF NOT EXISTS turns_gen ON turns(gen, tick); CREATE INDEX IF NOT EXISTS events_gen ON events(gen, tick);`);
  // Columns added after the first version.
  const columns = (table) => db.prepare(`PRAGMA table_info(${table})`).all();
  for (const [table, column, type] of [['lives', 'seen', 'TEXT'], ['lives', 'told', 'TEXT'], ['turns', 'learned', 'TEXT'], ['turns', 'haze', 'REAL'], ['turns', 'dopamine', 'REAL'], ['turns', 'oxytocin', 'REAL']]) {
    const now = columns(table).find((c) => c.name === column);
    if (!now) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    // An earlier version stored these numbers as text, which sorts 100 before 99.
    else if (now.type !== type) db.exec(`BEGIN; ALTER TABLE ${table} ADD COLUMN ${column}_new ${type}; UPDATE ${table} SET ${column}_new = CAST(${column} AS ${type}) WHERE ${column} IS NOT NULL; ALTER TABLE ${table} DROP COLUMN ${column}; ALTER TABLE ${table} RENAME COLUMN ${column}_new TO ${column}; COMMIT;`);
  }
  return db;
}

const usedMB = (db) => {
  const n = (p) => Object.values(db.prepare(`PRAGMA ${p}`).get())[0];
  return ((n('page_count') - n('freelist_count')) * n('page_size')) / 1048576;
};
// Over the limit, the oldest generations lose only their bulky text (prompt, options, reply).
// What was thought, said and done is kept for good.
export function trim(db, limit = LIMIT_MB) {
  while (usedMB(db) > limit) {
    const old = db.prepare('SELECT gen FROM turns WHERE prompt IS NOT NULL AND gen < (SELECT max(id) FROM generations) ORDER BY gen LIMIT 1').get();
    if (!old) return;
    db.prepare('UPDATE turns SET prompt = NULL, options = NULL, reply = NULL WHERE gen = ?').run(old.gen);
  }
}

// Records one generation. Its methods match the hooks of generation() in life.js.
export function recorder(db, { seed, number, minds, source }) {
  trim(db);
  const gen = Number(db.prepare('INSERT INTO generations (started, source, seed, number, minds) VALUES (?, ?, ?, ?, ?)').run(new Date().toISOString(), source, seed, number + 1, JSON.stringify(minds)).lastInsertRowid);
  const turn = db.prepare(`INSERT INTO turns (gen, tick, who, x, z, energy, water, warmth, health, thought, say, heard, views, action, type, failed, ms, options, prompt, reply, learned, haze, dopamine, oxytocin)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const result = db.prepare('UPDATE turns SET result = ? WHERE id = ?');
  const event = db.prepare('INSERT INTO events (gen, tick, who, kind, text, detail) VALUES (?, ?, ?, ?, ?, ?)');
  const current = {};
  return {
    gen,
    event: (tick, who, kind, text, detail = '') => event.run(gen, tick, who, kind, text, detail),
    decided(w, lives, b, c) {
      const t = c.trace || {};
      current[b.i] = turn.run(gen, w.tick, b.name, b.x, b.z, b.energy, b.water, b.warmth, b.health, c.thought || '', c.say || '', JSON.stringify(c.heard || []), JSON.stringify(c.views || {}),
        c.option.label, c.option.type, c.failed ? 1 : 0, t.ms ?? null, c.offered ? JSON.stringify(c.offered) : null, t.prompt ?? null, t.reply ?? null, c.learned ? JSON.stringify(c.learned) : null, t.haze || null, b.dopamine, b.oxytocin).lastInsertRowid;
    },
    acted(w, lives, b, c, text) { if (current[b.i]) result.run(text, current[b.i]); },
    died(w, lives, b) { event.run(gen, w.tick, b.name, 'died', b.dead, ''); },
    ended(lives, minds, failures = [], left = []) {
      const life = db.prepare('INSERT OR REPLACE INTO lives (gen, who, mind, days, cause, decisions, failures, felt, born_with, left_behind, seen, told) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      lives.forEach((l, i) => life.run(gen, l.name, minds[i], l.days, l.cause, l.decisions, failures[i] || 0, JSON.stringify(Object.values(l.felt)), JSON.stringify({ instincts: l.instincts, words: l.words, tales: l.tales }), JSON.stringify(left[i] || null), JSON.stringify(Object.values(l.seen || {})), JSON.stringify(l.told || [])));
      db.prepare('UPDATE generations SET ended = ? WHERE id = ?').run(new Date().toISOString(), gen);
    },
  };
}
