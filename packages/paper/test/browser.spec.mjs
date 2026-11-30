// The real wasm in Chromium, through the vanilla example (the M2 exit gate).
// Needs `wasm/` built first (see README: Build).
import { test, expect } from '@playwright/test';

test('the public API works end to end', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/examples/vanilla/');
  await page.waitForFunction(() => window.editor?.state === 'ready', null, { timeout: 150_000 });

  const r = await page.evaluate(async () => {
    const { createEditor, IMPORT_FORMATS, EXPORT_FORMATS } = await import('/dist/index.js');
    const ed = window.editor;
    const code = async (f) => {
      try {
        await f();
        return 'ok';
      } catch (e) {
        return e.code;
      }
    };
    const out = {};
    out.formats = JSON.stringify(ed.formats) === JSON.stringify({ import: IMPORT_FORMATS, export: EXPORT_FORMATS });
    out.commands = ed.commands.length;

    // Type, export, load back.
    ed.execute('text.insert', { text: 'Hello from the SDK' });
    const docx = await ed.export('docx');
    out.docxZip = docx[0] === 0x50 && docx[1] === 0x4b;
    out.pdf = new TextDecoder().decode((await ed.export('pdf')).slice(0, 5));
    await ed.load(new Uint8Array([]), { format: 'txt' });
    await ed.load(docx, { name: 'back.docx' });
    out.roundTrip = new TextDecoder().decode(await ed.export('txt')).includes('Hello from the SDK');

    // A password-protected copy, saved from inside the editor: the save event carries it.
    const saved = new Promise((res) => {
      const off = ed.on('save', (e) => (off(), res(e.bytes)));
    });
    ed.execute('file.saveAs', { path: 'locked.docx', password: 'pw' });
    const locked = await saved;
    out.noPassword = await code(() => ed.load(locked, { format: 'docx' }));
    out.wrongPassword = await code(() => ed.load(locked, { format: 'docx', password: 'nope' }));
    out.rightPassword = await code(() => ed.load(locked, { format: 'docx', password: 'pw' }));

    // Error codes.
    out.unknownCommand = await code(() => ed.execute('format.nope'));
    out.badExport = await code(() => ed.export('png'));
    out.badImport = await code(() => ed.load(new Uint8Array([1]), { format: 'exe' }));
    out.garbage = await code(() => ed.load(new Uint8Array([0, 159, 146, 150, 0, 1, 2, 255]), { name: 'x.zzz' }));

    // A second editor on the same page, then destroy both.
    const box = document.createElement('div');
    box.style.cssText = 'width:600px;height:400px';
    document.body.append(box);
    const second = await createEditor(box, { ui: 'pages' });
    second.execute('text.insert', { text: 'second' });
    out.separate = !new TextDecoder().decode(await ed.export('txt')).includes('second');
    second.destroy();
    out.canvasGone = box.querySelector('canvas') === null;
    out.afterDestroy = await code(() => second.export('docx'));
    return out;
  });

  expect(r).toEqual({
    formats: true,
    commands: expect.any(Number),
    docxZip: true,
    pdf: '%PDF-',
    roundTrip: true,
    noPassword: 'password-required',
    wrongPassword: 'wrong-password',
    rightPassword: 'ok',
    unknownCommand: 'unknown-command',
    badExport: 'unsupported-format',
    badImport: 'unsupported-format',
    garbage: 'unsupported-format',
    separate: true,
    canvasGone: true,
    afterDestroy: 'destroyed',
  });
  expect(r.commands).toBeGreaterThan(500);
  expect(errors).toEqual([]);
});
