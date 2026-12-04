// The website (website/, built) with the real wasm: the front page's live editor starts through the
// SDK as webpack bundled it, opens the sample, takes typing and exports; leaving the page destroys
// it. CI copies the build to .site/paper/ and the wasm to .site/paper/wasm/; skipped otherwise.
import { existsSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const built = existsSync(new URL('../.site/paper/index.html', import.meta.url));

test('the website demo works, and leaving the page destroys the editor', async ({ page }) => {
  test.skip(!built, 'needs the built website in .site/paper (see .github/workflows/ci.yml)');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/paper/');
  const download = page.getByRole('button', { name: 'Download .docx' });
  await expect(download).toBeEnabled({ timeout: 240_000 });
  await expect(page.locator('.paper-editor canvas')).toHaveCount(1);

  const text = await page.evaluate(async () => {
    window.__paper.execute('text.insert', { text: 'Typed on the website' });
    return new TextDecoder().decode(await window.__paper.export('txt'));
  });
  expect(text).toContain('Typed on the website');

  const [file] = await Promise.all([page.waitForEvent('download'), download.click()]);
  expect(file.suggestedFilename()).toBe('Paper sample.docx');

  // Client-side navigation to the docs unmounts the demo.
  await page.getByRole('link', { name: 'Docs', exact: true }).first().click();
  await expect(page).toHaveURL(/\/paper\/docs\/guide\/$/);
  expect(await page.evaluate(() => window.__paper.state)).toBe('destroyed');
  expect(errors).toEqual([]);
});
