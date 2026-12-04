// Install the packed tarballs into a fresh project the way a user would, then check:
// 1. the public types resolve and type-check (strict, React),
// 2. importing both packages and rendering <PaperEditor> on the server (Node, no DOM) works,
// 3. a page bundled from the installed packages, with the wasm copied from the package, is built
//    into packages/.consumer/www for the browser test (packages/paper-react/test/consumer.spec.mjs).
// Usage (from the repository root): node packages/scripts/consumer-test.mjs [npm-dist]
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repo = resolve(import.meta.dirname, '..', '..');
const dist = resolve(repo, process.argv[2] ?? 'npm-dist');
const app = join(repo, 'packages', '.consumer');
const sh = (cmd) => execSync(cmd, { cwd: app, stdio: 'inherit' });
const step = (name) => console.log(`\n== ${name}`);

// The same tool versions the repository tests with.
const dev = JSON.parse(readFileSync(join(repo, 'packages', 'paper-react', 'package.json'), 'utf8')).devDependencies;
const tarballs = readdirSync(dist).filter((f) => f.endsWith('.tgz'));
if (tarballs.length !== 2) throw new Error(`expected two tarballs in ${dist}, found ${tarballs.join(', ') || 'none'}`);

rmSync(app, { recursive: true, force: true });
mkdirSync(join(app, 'src'), { recursive: true });
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'paper-consumer-test', private: true, type: 'module' }, null, 2));

step('install the tarballs into a fresh project');
const deps = [
  ...tarballs.map((t) => `"${join(dist, t)}"`),
  `react@${dev.react}`,
  `react-dom@${dev['react-dom']}`,
  `@types/react@${dev['@types/react']}`,
  `@types/react-dom@${dev['@types/react-dom']}`,
  `typescript@${dev.typescript}`,
  `esbuild@${dev.esbuild}`,
];
sh(`npm install --no-audit --no-fund --loglevel=error ${deps.join(' ')}`);

step('types: strict type check against the installed packages');
writeFileSync(
  join(app, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: { target: 'ES2022', module: 'ES2022', moduleResolution: 'Bundler', lib: ['ES2022', 'DOM'], jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: false },
    include: ['src'],
  }),
);
writeFileSync(
  join(app, 'src', 'app.tsx'),
  `import { StrictMode, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { createEditor, PaperError, VERSION, type PaperEditor as Editor } from '@brekquater/paper';
import { PaperEditor, type PaperEditorInstance } from '@brekquater/paper-react';

// The plain API type-checks.
export async function plain(el: HTMLElement): Promise<Editor> {
  const ed = await createEditor(el, { toolbar: 'basic', permissions: { readOnly: true } });
  const pdf: Uint8Array<ArrayBuffer> = await ed.export('pdf');
  void pdf;
  ed.execute('format.bold');
  return ed;
}
void PaperError;

function App() {
  const ref = useRef<PaperEditorInstance | null>(null);
  return (
    <PaperEditor
      ref={ref}
      assets="./paper/"
      style={{ height: 600 }}
      onReady={(ed) => {
        (window as unknown as { editor: PaperEditorInstance; sdkVersion: string }).editor = ed;
        (window as unknown as { sdkVersion: string }).sdkVersion = VERSION;
      }}
      onError={(e) => ((window as unknown as { paperError: string }).paperError = e.code)}
    />
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><App /></StrictMode>);
`,
);
sh('npx tsc -p tsconfig.json');

step('server: import both packages and render <PaperEditor> in Node (no DOM)');
writeFileSync(
  join(app, 'ssr.mjs'),
  `import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
const sdk = await import('@brekquater/paper');
const { PaperEditor } = await import('@brekquater/paper-react');
if (typeof sdk.createEditor !== 'function' || !sdk.VERSION) throw new Error('the SDK exports are missing');
const html = renderToString(createElement(PaperEditor, { style: { height: 100 } }));
if (!html.startsWith('<div')) throw new Error('unexpected server render: ' + html);
if (typeof globalThis.window !== 'undefined') throw new Error('an import created window');
console.log('server render:', html);
`,
);
sh('node ssr.mjs');

step('browser page: bundle the app and copy the wasm from the installed package');
const www = join(app, 'www');
mkdirSync(www, { recursive: true });
sh(`npx esbuild src/app.tsx --bundle --format=esm --jsx=automatic --outfile=www/app.js --log-level=warning`);
cpSync(join(app, 'node_modules', '@brekquater', 'paper', 'wasm'), join(www, 'paper'), { recursive: true });
writeFileSync(
  join(www, 'index.html'),
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Paper consumer test</title></head><body style="margin:0"><div id="root"></div><script type="module" src="app.js"></script></body></html>\n',
);
console.log(`\nconsumer test: types and server render pass; page built in ${www}`);
