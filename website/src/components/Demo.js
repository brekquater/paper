// The live editor on the front page, through the public SDK. The wasm is served next to the site
// under wasm/ (.github/workflows/pages.yml puts it there).
import { useEffect, useRef, useState } from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { createEditor } from '@brekquater/paper';

/** Downloads `url` into the browser's cache, reporting the bytes so far. */
async function prefetch(url, onProgress) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`the editor could not be downloaded (HTTP ${response.status})`);
  // A compressed response can pass its Content-Length: the bar then just stays full.
  const total = Number(response.headers.get('content-length')) || 0;
  const reader = response.body.getReader();
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    loaded += value.length;
    onProgress(loaded, total);
  }
}

function download(name, bytes) {
  const url = URL.createObjectURL(new Blob([bytes]));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens the built-in sample document in place of the blank one. */
function openSample(editor) {
  const blank = (editor.execute('view.switchWindows')?.documents ?? []).map((d) => d.id);
  editor.execute('file.new', { template: 'sample' });
  for (const id of blank) editor.execute('file.closeDocument', { id, force: true });
}

export default function Demo() {
  const assets = useBaseUrl('wasm/');
  const stage = useRef(null);
  const picker = useRef(null);
  const editor = useRef(null);
  const name = useRef('Paper sample');
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState({ text: 'Loading the editor…', percent: null });
  const [failure, setFailure] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      // ponytail: fetched once here for the progress bar, then again by the SDK from the HTTP
      // cache; give the SDK a progress callback if a host needs this too.
      await prefetch(`${assets}paper_web_bg.wasm`, (loaded, total) => {
        if (!cancelled) {
          setProgress({
            text: `Loading the editor… ${(loaded / 1048576).toFixed(1)} MB`,
            percent: total ? Math.min(100, (loaded / total) * 100) : null,
          });
        }
      });
      if (cancelled) return;
      setProgress({ text: 'Starting…', percent: 100 });
      const created = await createEditor(stage.current, { assets });
      if (cancelled) return created.destroy();
      editor.current = created;
      window.__paper = created; // for the browser test
      openSample(created);
      created.on('save', ({ name: saved, bytes }) => download(saved, bytes));
      setReady(true);
      setNote('Click into the page and start typing, or open one of your own documents.');
    };
    start().catch((e) => !cancelled && setFailure(`Paper could not start: ${e.message ?? e}.`));
    // Leaving the page (client-side navigation) destroys the editor.
    return () => {
      cancelled = true;
      editor.current?.destroy();
      editor.current = null;
    };
  }, [assets]);

  const open = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || !editor.current) return;
    try {
      await editor.current.load(file);
      name.current = file.name.replace(/\.[^.]+$/, '');
      setNote(`Opened ${file.name}. It stays in this browser tab.`);
    } catch (e) {
      const password = e.code === 'password-required' ? window.prompt(`Password for ${file.name}:`) : null;
      if (!password) return setNote(`Could not open ${file.name}: ${e.message}`);
      editor.current.load(file, { password }).catch((again) => setNote(`Could not open ${file.name}: ${again.message}`));
    }
  };

  const save = (format) => async () => {
    try {
      download(`${name.current}.${format}`, await editor.current.export(format));
    } catch (e) {
      setNote(`Could not export: ${e.message}`);
    }
  };

  return (
    <section className="paper-demo" aria-label="Paper editor demo">
      <div className="paper-actions">
        <button className="paper-button paper-button--primary" disabled={!ready} onClick={() => picker.current.click()}>
          Open your DOCX
        </button>
        <button className="paper-button" disabled={!ready} onClick={save('docx')}>
          Download .docx
        </button>
        <button className="paper-button" disabled={!ready} onClick={save('pdf')}>
          Download .pdf
        </button>
        <input ref={picker} type="file" accept=".docx,.doc,.odt,.rtf,.html,.htm,.md,.txt" onChange={open} hidden />
      </div>
      <p className="paper-note" role="status">
        {note}
      </p>
      <p className="paper-small-screen">
        Paper&apos;s editor is built for a keyboard and a larger screen. It works here, but it is at its best on a desktop browser.
      </p>
      <div className="paper-stage">
        <div className="paper-editor" ref={stage} />
        {!ready && (
          <div className="paper-loader">
            {failure ? (
              <p className="paper-error" role="alert">
                {failure}
              </p>
            ) : (
              <>
                <div className={`paper-bar${progress.percent === null ? ' paper-bar--waiting' : ''}`}>
                  <i style={progress.percent === null ? undefined : { width: `${progress.percent}%` }} />
                </div>
                <span>{progress.text}</span>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
