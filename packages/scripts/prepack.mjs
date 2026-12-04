// Runs before `npm pack` / `npm publish` in a package folder (its `prepack` script): copies the
// repository's LICENSE and NOTICE in, and for the core package checks that the wasm build is there.
// Usage (from a package folder): node ../scripts/prepack.mjs [--wasm]
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const pkgDir = process.cwd();
const repo = join(pkgDir, '..', '..');
const fail = (msg) => {
  console.error(`prepack: ${msg}`);
  process.exit(1);
};

for (const f of ['LICENSE', 'NOTICE']) {
  if (!existsSync(join(repo, f))) fail(`${f} is missing from the repository root`);
  copyFileSync(join(repo, f), join(pkgDir, f));
}
if (!existsSync(join(pkgDir, 'dist', 'index.js'))) fail('dist/ is not built: run npm run build');

if (process.argv.includes('--wasm')) {
  for (const f of ['paper_web.js', 'paper_web_bg.wasm']) {
    if (!existsSync(join(pkgDir, 'wasm', f))) fail(`wasm/${f} is missing: build it first (docs/guide/quick-start.md, step 1)`);
  }
  // The glue names the wasm's exports; a build without `version` predates the version check.
  if (!readFileSync(join(pkgDir, 'wasm', 'paper_web.js'), 'utf8').includes('version')) {
    fail('wasm/paper_web.js has no version(): it is an old build');
  }
}
console.log(`prepack: ${JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).name} ready`);
