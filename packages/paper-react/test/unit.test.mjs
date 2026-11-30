// The component in jsdom against a fake wasm module: mount, unmount, Strict Mode, documents, events.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.test/' });
for (const k of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'Element']) {
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act, StrictMode, createElement: h, createRef } = React;
const { PaperEditor } = await import('../dist/index.js');
const { setLoader } = await import('../../paper/dist/loader.js');
const { VERSION } = await import('@brekquater/paper');

const rustError = (code, message) => Object.assign(new Error(message), { code });

let log;
let inners;
let gate;
beforeEach(() => {
  log = [];
  inners = [];
  gate = null;
  setLoader(async () => ({
    PaperEditor: {
      async create(canvas, ui) {
        if (gate) await gate;
        if (ui === 'pages' && log.includes('fail-pages')) throw rustError('init-failed', 'no GPU');
        const listeners = new Map();
        const inner = {
          ui,
          listeners,
          destroyed: false,
          on: (e, f) => listeners.set(f, e),
          off: (e, f) => listeners.delete(f),
          emit: (e, d) => [...listeners].filter(([, ev]) => ev === e).forEach(([f]) => f(d)),
          setAuthor: (n) => log.push(`author:${n}`),
          setPermissions: (ro, deny) => log.push(`permissions:${ro}:${deny.join(',')}`),
          setToolbar: (preset, layout, fileTab) => log.push(`toolbar:${preset}:${layout ?? ''}:${fileTab}`),
          execute: () => 'null',
          load(name, bytes, format) {
            log.push(`load:${name}:${bytes.length}:${format}`);
            if (format === 'docx') throw rustError('password-required', 'locked');
            return '{}';
          },
          export: () => new Uint8Array(),
          destroy() {
            inner.destroyed = true;
            log.push(`destroy:${ui}`);
          },
          free() {},
        };
        inners.push(inner);
        log.push(`create:${ui}`);
        return inner;
      },
      importFormats: () => [],
      exportFormats: () => [],
      commands: () => [],
      version: () => VERSION,
    },
  }));
});

/** Render into a fresh root; `flush` lets pending promises (start-up, loads) settle. */
async function render(el) {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(el));
  return {
    host,
    rerender: (next) => act(async () => root.render(next)),
    unmount: () => act(async () => root.unmount()),
  };
}
const flush = () => act(async () => new Promise((r) => setTimeout(r, 0)));
const live = () => inners.filter((i) => !i.destroyed);

test('mounts, reports ready, fills the ref and signs the author', async () => {
  const ref = createRef();
  let ready = null;
  const r = await render(h(PaperEditor, { ref, author: 'Ann', assets: '/p/', onReady: (e) => (ready = e) }));
  await flush();
  assert.ok(ready);
  assert.equal(ref.current, ready);
  assert.equal(ref.current.state, 'ready');
  assert.ok(log.includes('author:Ann'));
  assert.equal(r.host.querySelectorAll('canvas').length, 1);
  await r.unmount();
  assert.equal(ready.state, 'destroyed');
  assert.equal(live().length, 0);
});

test('Strict Mode and repeated mount/unmount leave no editor behind', async () => {
  for (let i = 0; i < 3; i++) {
    const r = await render(h(StrictMode, null, h(PaperEditor, { assets: '/p/' })));
    await flush();
    assert.equal(live().length, 1, `pass ${i}`);
    assert.equal(r.host.querySelectorAll('canvas').length, 1);
    await r.unmount();
    assert.equal(live().length, 0);
    assert.equal(r.host.querySelectorAll('canvas').length, 0);
  }
});

test('unmounting before start-up finishes destroys the editor when it arrives', async () => {
  let open;
  gate = new Promise((r) => (open = r));
  let ready = false;
  const r = await render(h(PaperEditor, { assets: '/p/', onReady: () => (ready = true) }));
  await r.unmount();
  open();
  await flush();
  assert.equal(ready, false);
  assert.equal(live().length, 0);
});

test('changing ui mounts a new editor; a failed start reports its code', async () => {
  const errors = [];
  const r = await render(h(PaperEditor, { assets: '/p/', onError: (e) => errors.push(e.code) }));
  await flush();
  log.push('fail-pages');
  await r.rerender(h(PaperEditor, { assets: '/p/', ui: 'pages', onError: (e) => errors.push(e.code) }));
  await flush();
  assert.deepEqual(errors, ['init-failed']);
  assert.equal(live().length, 0);
  assert.ok(log.includes('destroy:ribbon'));
  await r.unmount();
});

test('document opens when a new object is passed, not on every render', async () => {
  const errors = [];
  const doc = { data: new Uint8Array([1, 2, 3]), name: 'a.md', format: 'md' };
  const props = { assets: '/p/', document: doc, onError: (e) => errors.push(e.code) };
  const r = await render(h(PaperEditor, props));
  await flush();
  await r.rerender(h(PaperEditor, { ...props, className: 'x' }));
  await flush();
  assert.deepEqual(log.filter((l) => l.startsWith('load')), ['load:a.md:3:md']);
  await r.rerender(h(PaperEditor, { ...props, document: { data: new Uint8Array([9]), format: 'docx' } }));
  await flush();
  assert.deepEqual(errors, ['password-required']);
  await r.unmount();
});

test('event props: the latest callback hears events, without resubscribing', async () => {
  const seen = [];
  const r = await render(h(PaperEditor, { assets: '/p/', onDirty: (e) => seen.push(['first', e.dirty]) }));
  await flush();
  const inner = live()[0];
  const subscribed = inner.listeners.size;
  await r.rerender(h(PaperEditor, { assets: '/p/', onDirty: (e) => seen.push(['second', e.dirty]) }));
  inner.emit('dirty', { dirty: true });
  assert.equal(inner.listeners.size, subscribed);
  assert.deepEqual(seen, [['second', true]]);
  await r.unmount();
});

test('permissions prop: applied when ready, by value, and when it changes', async () => {
  const r = await render(h(PaperEditor, { assets: '/p/', permissions: { readOnly: true } }));
  await flush();
  await r.rerender(h(PaperEditor, { assets: '/p/', permissions: { readOnly: true } }));
  await r.rerender(h(PaperEditor, { assets: '/p/', permissions: { deny: ['review.*'] } }));
  assert.deepEqual(log.filter((l) => l.startsWith('permissions')), ['permissions:true:', 'permissions:false:review.*']);
  await r.unmount();
});

test('toolbar prop: set at start-up, by value, and when it changes', async () => {
  const r = await render(h(PaperEditor, { assets: '/p/', toolbar: 'basic' }));
  await flush();
  await r.rerender(h(PaperEditor, { assets: '/p/', toolbar: 'basic' }));
  await r.rerender(h(PaperEditor, { assets: '/p/', toolbar: 'full', fileTab: false }));
  assert.deepEqual(log.filter((l) => l.startsWith('toolbar')), ['toolbar:basic::undefined', 'toolbar:full::false']);
  await r.unmount();
});
