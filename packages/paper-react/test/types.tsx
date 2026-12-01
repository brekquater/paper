// Type tests: compiled with `tsc --noEmit` (npm run typecheck), never run.
import { useRef } from 'react';
import { PaperEditor, type PaperEditorInstance } from '../src/index.js';

export function Uses({ file }: { file: File }) {
  const ref = useRef<PaperEditorInstance | null>(null);
  const save = async () => {
    const bytes: Uint8Array | undefined = await ref.current?.export('docx');
    void bytes;
  };
  void save;
  return (
    <>
      <PaperEditor
        ref={ref}
        ui="pages"
        author="Ann"
        permissions={{ readOnly: true, deny: ['review.*'] }}
        toolbar="basic"
        fileTab={false}
        document={{ data: file, password: 'pw' }}
        style={{ height: 600 }}
        onReady={(ed) => ed.execute('format.bold')}
        onError={(e) => void e.code}
        onSave={({ name, bytes }) => void [name, bytes.byteLength]}
        onDirty={({ dirty }) => void dirty}
      />
      {/* @ts-expect-error: ui is ribbon or pages */}
      <PaperEditor ui="full" />
      {/* @ts-expect-error: not an import format */}
      <PaperEditor document={{ data: file, format: 'exe' }} />
    </>
  );
}
