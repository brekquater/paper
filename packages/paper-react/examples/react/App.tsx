// The React demo (M3 exit gate): repeated mount/unmount, a controlled document, the config surface.
import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PaperEditor, type PaperDocument, type PaperEditorInstance } from '../../src/index.js';

function App() {
  const editor = useRef<PaperEditorInstance | null>(null);
  const [mounted, setMounted] = useState(true);
  const [ui, setUi] = useState<'ribbon' | 'pages'>('ribbon');
  const [doc, setDoc] = useState<PaperDocument>();
  const [status, setStatus] = useState('Loading…');
  const [mounts, setMounts] = useState(0);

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
          document={doc}
          style={{ flex: 1, minHeight: 0 }}
          onReady={(ed) => {
            (window as unknown as { editor: PaperEditorInstance }).editor = ed;
            setMounts((n) => n + 1);
            setStatus('Ready');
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
