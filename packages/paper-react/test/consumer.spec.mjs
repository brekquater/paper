// The page packages/scripts/consumer-test.mjs builds from the installed tarballs: the editor starts
// with the wasm copied out of the package, and the SDK and wasm versions match. Skipped when the
// page hasn't been built.
import { existsSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const built = existsSync(new URL('../../.consumer/www/index.html', import.meta.url));

test('the packed packages work in a fresh project', async ({ page }) => {
  test.skip(!built, 'run node packages/scripts/consumer-test.mjs first');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/.consumer/www/');
  await page.waitForFunction(() => window.editor?.state === 'ready' || window.paperError, null, { timeout: 240_000 });
  expect(await page.evaluate(() => window.paperError ?? null)).toBeNull();
  const r = await page.evaluate(async () => {
    window.editor.execute('text.insert', { text: 'Installed from the tarball' });
    const docx = await window.editor.export('docx');
    return { zip: docx[0] === 0x50 && docx[1] === 0x4b, version: window.sdkVersion };
  });
  expect(r.zip).toBe(true);
  expect(r.version).toMatch(/^\d+\.\d+\.\d+/);
  expect(errors).toEqual([]);
});
