// The React demo (M3 exit gate) in Chromium with the real wasm: sizing, repeated mount/unmount,
// read-only, the basic toolbar without File, canExecute, a controlled document and export.
// Needs ../paper/wasm built (see ../paper/README.md) and the demo bundled (npm run test:browser does).
import { test, expect } from '@playwright/test';

const ready = (page) => page.waitForFunction(() => window.editor?.state === 'ready' && document.getElementById('status')?.textContent !== 'Loading…', null, { timeout: 240_000 });
const code = (page, js) =>
  page.evaluate(async (src) => {
    try {
      await new Function('ed', `return (async () => { ${src} })()`)(window.editor);
      return 'ok';
    } catch (e) {
      return e.code ?? String(e);
    }
  }, js);

test('the React demo works end to end', async ({ page }, info) => {
  const errors = [];
  const consoleErrors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Console errors include GPU fallback notices without a GPU: reported, not failed on.
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  await page.goto('/paper-react/examples/react/');
  await ready(page);

  // The canvas fills the component's element.
  const fit = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    const a = c.getBoundingClientRect();
    const b = c.parentElement.getBoundingClientRect();
    return { w: Math.abs(a.width - b.width) < 2, h: Math.abs(a.height - b.height) < 2, tall: a.height > 200 };
  });
  expect(fit).toEqual({ w: true, h: true, tall: true });

  // Repeated mount/unmount: never more than one canvas, each mount ready again.
  for (let i = 0; i < 3; i++) {
    await page.click('#toggle');
    await expect(page.locator('canvas')).toHaveCount(0);
    await page.click('#toggle');
    await ready(page);
    await expect(page.locator('canvas')).toHaveCount(1);
  }
  expect(Number(await page.getAttribute('#status', 'data-mounts'))).toBe(4);

  // Typing and the host's Bold button.
  expect(await code(page, `ed.execute('text.insert', { text: 'React demo text' })`)).toBe('ok');
  await page.evaluate(() => window.editor.execute('select.all'));
  await expect(page.locator('#bold')).toBeEnabled();

  // Read-only: edits refused, the host's Bold greyed out; selecting and exporting still work.
  await page.check('#readonly');
  await expect(page.locator('#bold')).toBeDisabled();
  expect(await code(page, `ed.execute('text.insert', { text: 'x' })`)).toBe('permission-denied');
  expect(await code(page, `ed.execute('select.all')`)).toBe('ok');
  expect(await page.evaluate(() => window.editor.canExecute('format.bold'))).toBe(false);
  await page.uncheck('#readonly');
  await expect(page.locator('#bold')).toBeEnabled();

  // The basic toolbar has no File tab: nothing opens it.
  await page.selectOption('#toolbar', 'basic');
  expect(await code(page, `ed.execute('ui.tab', { tab: 'File' })`)).toBe('command-failed');
  await page.selectOption('#toolbar', 'full');
  expect(await code(page, `ed.execute('ui.tab', { tab: 'Home' })`)).toBe('ok');

  // The text survived all of it, and exports.
  const txt = await page.evaluate(async () => new TextDecoder().decode(await window.editor.export('txt')));
  expect(txt).toContain('React demo text');

  // A controlled document: picking a file opens it.
  await page.setInputFiles('#open', { name: 'opened.md', mimeType: 'text/markdown', buffer: Buffer.from('# Opened through the document prop\n') });
  await page.waitForFunction(async () => new TextDecoder().decode(await window.editor.export('txt')).includes('Opened through the document prop'), null, { timeout: 30_000 });

  await info.attach('console errors', { body: consoleErrors.join(String.fromCharCode(10)) || '(none)', contentType: 'text/plain' });
  expect(errors).toEqual([]);
});
