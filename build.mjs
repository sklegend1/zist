// Builds one program file that needs nothing installed: npm run build
// It joins the source, the pages and three.js to a copy of the Node.js that runs this script,
// so each system builds its own file (see .github/workflows/release.yml).
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { inject } from 'postject';

const mac = process.platform === 'darwin', out = `dist/zist${process.platform === 'win32' ? '.exe' : ''}`;
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
await build({ entryPoints: ['src/app.js'], outfile: 'dist/app.cjs', bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['@github/copilot-sdk'], define: { 'import.meta.url': '"file:///"' }, logLevel: 'warning' });
const assets = Object.fromEntries([...readdirSync('public').map((f) => `public/${f}`), 'node_modules/three/build/three.module.js', 'node_modules/three/build/three.core.js'].map((f) => [f, f]));
writeFileSync('dist/sea.json', JSON.stringify({ main: 'dist/app.cjs', output: 'dist/zist.blob', disableExperimentalSEAWarning: true, assets }));
execFileSync(process.execPath, ['--experimental-sea-config', 'dist/sea.json'], { stdio: 'inherit' });
copyFileSync(process.execPath, out);
chmodSync(out, 0o755);
if (mac) execFileSync('codesign', ['--remove-signature', out]);
await inject(out, 'NODE_SEA_BLOB', readFileSync('dist/zist.blob'), { sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2', ...(mac ? { machoSegmentName: 'NODE_SEA' } : {}) });
if (mac) execFileSync('codesign', ['--sign', '-', out]);
for (const f of ['app.cjs', 'sea.json', 'zist.blob']) rmSync(`dist/${f}`);
for (const f of ['LICENSE', 'THIRD_PARTY.md']) copyFileSync(f, `dist/${f}`);
console.log(`${out}: ${(statSync(out).size / 1e6).toFixed(0)} MB`);
