// Pack both npm packages the same way every time: `npm pack` (which runs each package's prepack),
// check what went into each tarball, and write SHA256SUMS and BUILDINFO.json next to them.
// Usage (from the repository root): node packages/scripts/pack.mjs [out dir, default npm-dist]
// The core package's wasm/ must be built first (docs/guide/quick-start.md, step 1).
import { execFileSync, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repo = resolve(import.meta.dirname, '..', '..');
const out = resolve(repo, process.argv[2] ?? 'npm-dist');
// npm is a script on Windows, so it runs through the shell (one quoted command line).
const npm = (args, cwd) => execSync(`npm ${args}`, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const tryRun = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return 'unknown';
  }
};

/** What each tarball must and must not hold (paths inside the package). */
const EXPECT = {
  paper: {
    must: ['package.json', 'README.md', 'LICENSE', 'NOTICE', 'dist/index.js', 'dist/index.d.ts', 'dist/version.js', 'wasm/paper_web.js', 'wasm/paper_web_bg.wasm'],
  },
  'paper-react': { must: ['package.json', 'README.md', 'LICENSE', 'NOTICE', 'dist/index.js', 'dist/index.d.ts'] },
};
const NEVER = [/^src\//, /^test\//, /^examples\//, /^node_modules\//, /\.test\./, /^tsconfig/, /^playwright/];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const sums = [];
const packed = {};
for (const name of Object.keys(EXPECT)) {
  const dir = join(repo, 'packages', name);
  // prepack's own output comes first on stdout; the JSON is the array after it.
  const stdout = npm(`pack --json --pack-destination "${out}"`, dir);
  const [info] = JSON.parse(stdout.slice(stdout.search(/^\[/m)));
  const files = info.files.map((f) => f.path);
  const missing = EXPECT[name].must.filter((f) => !files.includes(f));
  const extra = files.filter((f) => NEVER.some((re) => re.test(f)));
  if (missing.length || extra.length) {
    console.error(`${info.filename}: missing ${JSON.stringify(missing)}, should not contain ${JSON.stringify(extra)}`);
    process.exit(1);
  }
  const sha = createHash('sha256').update(readFileSync(join(out, info.filename))).digest('hex');
  sums.push(`${sha}  ${info.filename}`);
  packed[info.name] = { version: info.version, file: info.filename, size: info.size, unpackedSize: info.unpackedSize, files: files.length, sha256: sha };
  console.log(`${info.filename}: ${(info.size / 1e6).toFixed(1)} MB packed, ${files.length} files`);
}

writeFileSync(join(out, 'SHA256SUMS'), `${sums.join('\n')}\n`);
const buildinfo = {
  commit: tryRun('git', ['rev-parse', 'HEAD']),
  dirty: tryRun('git', ['status', '--porcelain']) !== '',
  rustc: tryRun('rustc', ['-V']),
  wasmBindgen: tryRun('wasm-bindgen', ['--version']),
  node: process.version,
  npm: npm('-v', repo).trim(),
  packages: packed,
};
writeFileSync(join(out, 'BUILDINFO.json'), `${JSON.stringify(buildinfo, null, 2)}\n`);
console.log(`packed into ${out}`);
