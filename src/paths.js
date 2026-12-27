// Where files live. From source everything is inside the project folder. The ready-made program
// carries its pages inside itself and keeps what it writes in a "zist" folder in the user's home.
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const sea = process.getBuiltinModule('node:sea');
export const PACKED = !!sea?.isSea();
export const HOME = process.env.ZIST_HOME || (PACKED ? join(homedir(), 'zist') : fileURLToPath(new URL('../', import.meta.url)));
mkdirSync(join(HOME, 'data'), { recursive: true });
export const home = (p) => join(HOME, p);

// The program's own files, such as pages and scripts: read only.
const own = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
export function has(p) {
  if (!PACKED) return existsSync(own(p));
  try { sea.getRawAsset(p); return true; } catch { return false; }
}
export const read = (p) => (PACKED ? Readable.from([Buffer.from(sea.getRawAsset(p))]) : createReadStream(own(p)));
