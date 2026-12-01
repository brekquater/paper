// Unit tests against a fake wasm module: lifecycle, errors and input conversion.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createEditor, PaperError, IMPORT_FORMATS, EXPORT_FORMATS, VERSION } from '../dist/index.js';
import { setLoader } from '../dist/loader.js';

/** A wasm error the way Rust throws it: an Error with a `code`. */
const rustError = (code, message) => Object.assign(new Error(message), { code });

let calls;
let loads;
function fakeModule() {
  return {
    PaperEditor: {
      async create(canvas, ui) {
        calls.push(['create', ui]);
        if (ui === 'broken') throw rustError('invalid-argument', 'bad ui');
        const listeners = new Map();
        return {
          on(e, f) {
            if (!['change', 'selectionchange', 'dirty', 'save'].includes(e)) throw rustError('invalid-argument', 'unknown event');
            listeners.set(f, e);
          },
          off: (e, f) => listeners.delete(f),
          emit: (e, d) => [...listeners].filter(([, ev]) => ev === e).forEach(([f]) => f(d)),
          setAuthor: (n) => calls.push(['author', n]),
          setPermissions: (ro, deny) => calls.push(['permissions', ro, deny]),
          canExecute: (id) => id !== 'review.newComment',
          setToolbar(preset, layout, fileTab) {
            if (preset === 'tiny') throw rustError('invalid-argument', 'bad toolbar');
            calls.push(['toolbar', preset, layout, fileTab]);
          },
          execute(id, params) {
            if (id === 'nope') throw rustError('unknown-command', 'unknown command "nope"');
            if (id === 'review.newComment') throw rustError('permission-denied', 'review.newComment: not allowed in this editor');
            return JSON.stringify({ id, params });
          },
          load(name, bytes, format, password) {
            loads.push({ name, bytes: [...bytes], format, password });
            if (format === 'docx' && password === undefined) throw rustError('password-required', 'locked');
            return '{}';
          },
          export: (f) => new TextEncoder().encode(f),
          destroy: () => calls.push(['destroy']),
          free: () => calls.push(['free']),
          listeners,
        };
      },
      importFormats: () => [...IMPORT_FORMATS],
      exportFormats: () => [...EXPORT_FORMATS],
      commands: () => ['edit.undo', 'format.bold'],
      version: () => VERSION,
    },
  };
}

function fakeContainer() {
  const children = [];
  const doc = {
    createElement: () => {
      const c = { style: {}, remove: () => children.splice(children.indexOf(c), 1) };
      return c;
    },
  };
  const box = {
    ownerDocument: doc,
    children,
    fullscreen: 0,
    appendChild(c) {
      c.parentElement = box;
      children.push(c);
    },
    async requestFullscreen() {
      box.fullscreen++;
    },
  };
  return box;
}

let loaderRuns;
beforeEach(() => {
  calls = [];
  loads = [];
  loaderRuns = 0;
  setLoader(async () => {
    loaderRuns++;
    return fakeModule();
  });
});

test('create mounts a canvas, shares the module and signs the author', async () => {
  const box = fakeContainer();
  const a = await createEditor(box, { assets: 'https://example.test/p/', author: 'Ann' });
  const b = await createEditor(box, { assets: 'https://example.test/p/' });
  assert.equal(loaderRuns, 1);
  assert.equal(box.children.length, 2);
  assert.deepEqual(calls.slice(0, 2), [['create', 'ribbon'], ['author', 'Ann']]);
  assert.equal(a.state, 'ready');
  assert.deepEqual(a.formats.import, IMPORT_FORMATS);
  assert.deepEqual(a.commands, ['edit.undo', 'format.bold']);
  a.destroy();
  b.destroy();
  assert.equal(box.children.length, 0);
});

test('a failed start removes its canvas and keeps the code', async () => {
  const box = fakeContainer();
  await assert.rejects(createEditor(box, { assets: 'https://example.test/p/', ui: 'broken' }), (e) => e instanceof PaperError && e.code === 'invalid-argument');
  assert.equal(box.children.length, 0);
});

test('a wasm that will not load is init-failed and can be retried', async () => {
  setLoader(async () => {
    loaderRuns++;
    throw new Error('404');
  });
  const box = fakeContainer();
  await assert.rejects(createEditor(box, { assets: 'https://example.test/x/' }), (e) => e.code === 'init-failed');
  await assert.rejects(createEditor(box, { assets: 'https://example.test/x/' }), (e) => e.code === 'init-failed');
  assert.equal(loaderRuns, 2);
});

test('createEditor needs an element', async () => {
  await assert.rejects(createEditor(null), (e) => e.code === 'invalid-argument');
});

test('execute passes JSON both ways and maps errors', async () => {
  const ed = await createEditor(fakeContainer(), { assets: 'https://example.test/p/' });
  assert.deepEqual(ed.execute('format.bold'), { id: 'format.bold', params: '' });
  assert.deepEqual(ed.execute('text.insert', { text: 'hi' }), { id: 'text.insert', params: '{"text":"hi"}' });
  assert.throws(() => ed.execute('nope'), (e) => e instanceof PaperError && e.code === 'unknown-command');
});

test('load takes bytes, buffers and blobs, and passes format and password', async () => {
  const ed = await createEditor(fakeContainer(), { assets: 'https://example.test/p/' });
  assert.deepEqual(await ed.load(new Uint8Array([1, 2])), { warnings: [] });
  await ed.load(new Uint8Array([3]).buffer, { format: 'md', name: 'n.md' });
  await ed.load(new File([new Uint8Array([4])], 'r.odt'));
  await ed.load(new Uint8Array([5]), { format: 'docx', password: 'pw' });
  assert.deepEqual(loads, [
    { name: 'document', bytes: [1, 2], format: undefined, password: undefined },
    { name: 'n.md', bytes: [3], format: 'md', password: undefined },
    { name: 'r.odt', bytes: [4], format: undefined, password: undefined },
    { name: 'document', bytes: [5], format: 'docx', password: 'pw' },
  ]);
  await assert.rejects(ed.load(new Uint8Array([6]), { format: 'docx' }), (e) => e.code === 'password-required');
  await assert.rejects(ed.load('text'), (e) => e.code === 'invalid-argument');
});

test('export returns bytes', async () => {
  const ed = await createEditor(fakeContainer(), { assets: 'https://example.test/p/' });
  assert.equal(new TextDecoder().decode(await ed.export('pdf')), 'pdf');
});

test('on returns an unsubscribe; one listener is registered once', async () => {
  let inner;
  setLoader(async () => {
    const m = fakeModule();
    const create = m.PaperEditor.create;
    m.PaperEditor.create = async (...a) => (inner = await create(...a));
    return m;
  });
  const ed = await createEditor(fakeContainer(), { assets: 'https://example.test/p/' });
  const seen = [];
  const f = (d) => seen.push(d);
  const off = ed.on('dirty', f);
  ed.on('dirty', f);
  assert.equal(inner.listeners.size, 1);
  inner.emit('dirty', { dirty: true });
  assert.throws(() => ed.on('nope', f), (e) => e.code === 'invalid-argument');
  off();
  off();
  assert.equal(inner.listeners.size, 0);
  inner.emit('dirty', { dirty: false });
  assert.deepEqual(seen, [{ dirty: true }]);
});

test('after destroy every call throws destroyed; destroy twice is fine', async () => {
  const ed = await createEditor(fakeContainer(), { assets: 'https://example.test/p/' });
  ed.destroy();
  ed.destroy();
  assert.equal(ed.state, 'destroyed');
  assert.deepEqual(calls.filter(([c]) => c === 'destroy' || c === 'free'), [['destroy'], ['free']]);
  assert.throws(() => ed.execute('edit.undo'), (e) => e.code === 'destroyed');
  await assert.rejects(ed.load(new Uint8Array()), (e) => e.code === 'destroyed');
  await assert.rejects(ed.export('docx'), (e) => e.code === 'destroyed');
  assert.throws(() => ed.on('change', () => {}), (e) => e.code === 'destroyed');
});

test('importing the package touches no browser globals', async () => {
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../dist/index.js', import.meta.url), 'utf8'));
  assert.ok(!/^\s*(window|document)\./m.test(src));
});

test('permissions: set at create, replaced later, refusals keep their code', async () => {
  const ed = await createEditor(fakeContainer(), { assets: 'https://example.test/p/', permissions: { readOnly: true } });
  ed.setPermissions({ deny: ['review.*', 'format.bold'] });
  ed.setPermissions({});
  assert.deepEqual(calls.filter(([c]) => c === 'permissions'), [
    ['permissions', true, []],
    ['permissions', false, ['review.*', 'format.bold']],
    ['permissions', false, []],
  ]);
  assert.throws(() => ed.execute('review.newComment'), (e) => e instanceof PaperError && e.code === 'permission-denied');
  ed.destroy();
  assert.throws(() => ed.setPermissions({ readOnly: true }), (e) => e.code === 'destroyed');
});

test('toolbar: presets and layouts reach the wasm; none given, none sent', async () => {
  await createEditor(fakeContainer(), { assets: 'https://example.test/p/' });
  assert.deepEqual(calls.filter(([c]) => c === 'toolbar'), []);
  const ed = await createEditor(fakeContainer(), { assets: 'https://example.test/p/', toolbar: 'basic' });
  const layout = { tabs: [{ name: 'Draw', hidden: true }], qat: ['edit.undo'] };
  ed.setToolbar(layout, { fileTab: false });
  ed.setToolbar('full');
  await createEditor(fakeContainer(), { assets: 'https://example.test/p/', fileTab: false });
  assert.deepEqual(calls.filter(([c]) => c === 'toolbar'), [
    ['toolbar', 'basic', undefined, undefined],
    ['toolbar', 'custom', JSON.stringify(layout), false],
    ['toolbar', 'full', undefined, undefined],
    ['toolbar', 'full', undefined, false],
  ]);
  assert.throws(() => ed.setToolbar('tiny'), (e) => e.code === 'invalid-argument');
});

test('canExecute asks the editor; requestFullscreen uses the container', async () => {
  const box = fakeContainer();
  const ed = await createEditor(box, { assets: 'https://example.test/p/' });
  assert.equal(ed.canExecute('format.bold'), true);
  assert.equal(ed.canExecute('review.newComment'), false);
  await ed.requestFullscreen();
  assert.equal(box.fullscreen, 1);
  ed.destroy();
  assert.throws(() => ed.canExecute('format.bold'), (e) => e.code === 'destroyed');
  await assert.rejects(ed.requestFullscreen(), (e) => e.code === 'destroyed');
});

test('a wasm build of another version is refused before anything mounts', async () => {
  for (const version of [() => '0.0.1', undefined]) {
    setLoader(async () => {
      const m = fakeModule();
      if (version) m.PaperEditor.version = version;
      else delete m.PaperEditor.version;
      return m;
    });
    const box = fakeContainer();
    await assert.rejects(createEditor(box, { assets: 'https://example.test/v/' }), (e) => e instanceof PaperError && e.code === 'version-mismatch' && e.message.includes(VERSION));
    assert.equal(box.children.length, 0);
  }
});

test('VERSION is the package version', async () => {
  const pkg = JSON.parse(await import('node:fs').then((fs) => fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')));
  assert.equal(VERSION, pkg.version);
});

test('the API reference documents every export and editor method', async () => {
  const fs = await import('node:fs');
  const doc = fs.readFileSync(new URL('../../../docs/guide/api.md', import.meta.url), 'utf8');
  const sdk = await import('../dist/index.js');
  const names = Object.keys(sdk).filter((n) => n !== 'PaperEditor');
  const methods = Object.getOwnPropertyNames(sdk.PaperEditor.prototype).filter((n) => n !== 'constructor');
  const missing = [...names, ...methods].filter((n) => !doc.includes(`\`${n}`));
  assert.deepEqual(missing, [], 'add these to docs/guide/api.md');
});

test('bundlers are told to leave the wasm loader import alone', async () => {
  const fs = await import('node:fs');
  const built = fs.readFileSync(new URL('../dist/loader.js', import.meta.url), 'utf8');
  assert.match(built, /import\(\s*\/\* webpackIgnore: true \*\/ \/\* @vite-ignore \*\//);
});
