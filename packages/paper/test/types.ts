// Type tests: compiled with `tsc --noEmit` (npm run typecheck), never run.
import { createEditor, PaperError, type ErrorCode, type EditorEvents } from '../src/index.js';

export async function uses(el: HTMLElement): Promise<void> {
  const ed = await createEditor(el, { ui: 'pages', assets: '/paper/', author: 'Ann', permissions: { readOnly: true } });
  ed.setPermissions({ deny: ['review.*', 'format.bold'] });
  const can: boolean = ed.canExecute('format.bold');
  const full: Promise<void> = ed.requestFullscreen();
  void can, full;
  ed.setToolbar('basic');
  ed.setToolbar({ tabs: [{ name: 'Mine', custom: true, groups: [{ name: 'G', commands: ['format.bold'] }] }], qat: ['edit.undo'] }, { fileTab: false });
  // @ts-expect-error: not a preset
  ed.setToolbar('tiny');
  // @ts-expect-error: not a command
  ed.setToolbar({ qat: ['edit.nope'] });
  // @ts-expect-error: not a command or a group
  ed.setPermissions({ deny: ['format.nope'] });
  await ed.load(new Blob([]), { format: 'docx', password: 'pw' });
  const pdf: Uint8Array = await ed.export('pdf');
  ed.execute('format.bold');
  ed.execute('text.insert', { text: 'hi' });
  ed.execute('ui.crop');
  const off: () => void = ed.on('save', (e) => {
    const bytes: Uint8Array = e.bytes;
    const saveAs: boolean = e.saveAs;
    void bytes, saveAs;
  });
  off();
  ed.on('dirty', (e: EditorEvents['dirty']) => void e.dirty);
  try {
    ed.destroy();
  } catch (e) {
    if (e instanceof PaperError) {
      const code: ErrorCode = e.code;
      void code;
    }
  }
  void pdf;

  // @ts-expect-error: not an export format
  await ed.export('png');
  // @ts-expect-error: not a command
  ed.execute('format.nope');
  // @ts-expect-error: not an event
  ed.on('click', () => {});
  // @ts-expect-error: ui is ribbon or pages
  await createEditor(el, { ui: 'full' });
  // @ts-expect-error: not an import format
  await ed.load(new Uint8Array(), { format: 'exe' });
}
