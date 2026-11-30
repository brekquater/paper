// The React demo (M3 exit gate): repeated mount/unmount, a controlled document, the config surface.
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PaperEditor, type PaperDocument, type PaperEditorInstance } from '../../src/index.js';

function App() {
  const editor = useRef<PaperEditorInstance | null>(null);
  const [mounted, setMounted] = useState(true);
  const [ui, setUi] = useState<'ribbon' | 'pages'>('ribbon');
  const [doc, setDoc] = useState<PaperDocument>();
  const [status, setStatus] = useState('Loading…');
  const [mounts, setMounts] = useState(0);
  const [toolbar, setToolbar] = useState<'full' | 'basic'>('full');
  const [readOnly, setReadOnly] = useState(false);
  const [canBold, setCanBold] = useState(false);
  const refresh = () => setCanBold(editor.current?.canExecute('format.bold') ?? false);
  // The editor's own effects (its new permissions) run before this one.
  useEffect(refresh, [readOnly]);

  const download = async () => {
    const bytes = await editor.current?.export('docx');
    if (!bytes) return;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes])), download: 'document.docx' });
    a.click();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', font: '14px system-ui' }}>
      <header style={{ display: 'flex', gap: 8, padding: 8, alignItems: 'center', borderBottom: '1px solid #ddd' }}>
        <button id="toggle" onClick={() => setMounted((m) => !m)}>{mounted ? 'Unmount' : 'Mount'}</button>
        <select id="ui" value={ui} onChange={(e) => setUi(e.target.value as 'ribbon' | 'pages')}>
          <option value="ribbon">Ribbon</option>
          <option value="pages">Pages only</option>
        </select>
        <select id="toolbar" value={toolbar} onChange={(e) => setToolbar(e.target.value as 'full' | 'basic')}>
          <option value="full">Full ribbon</option>
          <option value="basic">Basic toolbar</option>
        </select>
        <label>
          <input type="checkbox" id="readonly" checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} /> Read-only
        </label>
        <button id="bold" disabled={!canBold} onClick={() => editor.current?.execute('format.bold')}>Host Bold</button>
        <button id="fullscreen" onClick={() => editor.current?.requestFullscreen()}>Fullscreen</button>
        <input type="file" id="open" onChange={(e) => e.target.files?.[0] && setDoc({ data: e.target.files[0] })} />
        <button id="download" onClick={download}>Download .docx</button>
        <span id="status" style={{ marginLeft: 'auto' }} data-mounts={mounts}>{status}</span>
      </header>
      {mounted && (
        <PaperEditor
          ref={editor}
          ui={ui}
          assets="/paper/wasm/"
          author="Demo user"
          toolbar={toolbar}
          permissions={{ readOnly }}
          onSelectionChange={refresh}
          document={doc}
          style={{ flex: 1, minHeight: 0 }}
          onReady={(ed) => {
            (window as unknown as { editor: PaperEditorInstance }).editor = ed;
            setMounts((n) => n + 1);
            setStatus('Ready');
            refresh();
          }}
          onError={(e) => setStatus(`${e.code}: ${e.message}`)}
          onDirty={({ dirty }) => setStatus(dirty ? 'Edited' : 'Saved')}
          onSave={({ name }) => setStatus(`Saved ${name} (host decides where)`)}
        />
      )}
    </div>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><App /></StrictMode>);
