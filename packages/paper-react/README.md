# @brekquater/paper-react

Paper's document editor as a React component: a thin adapter over `@brekquater/paper` (ADR 0005).
Status: M3, not published. React 18 or later.

```tsx
import { useRef, useState } from 'react';
import { PaperEditor, type PaperDocument, type PaperEditorInstance } from '@brekquater/paper-react';

function Editor() {
  const editor = useRef<PaperEditorInstance | null>(null);
  const [doc, setDoc] = useState<PaperDocument>();
  return (
    <>
      <input type="file" onChange={(e) => e.target.files?.[0] && setDoc({ data: e.target.files[0] })} />
      <button onClick={async () => upload(await editor.current!.export('docx'))}>Save</button>
      <PaperEditor
        ref={editor}
        document={doc}
        author="Ann Lee"
        style={{ height: 640 }}
        onError={(e) => e.code === 'password-required' && askForPassword()}
        onDirty={({ dirty }) => setUnsaved(dirty)}
        onSave={({ name, bytes }) => upload(bytes, name)}
      />
    </>
  );
}
```

| Prop | |
|---|---|
| `ui` | `ribbon` (default) or `pages`. Changing it mounts a new editor. |
| `assets` | Where `paper_web.js` and `paper_web_bg.wasm` are served. Changing it mounts a new editor. |
| `author` | The name comments and tracked changes are signed with (display only). |
| `toolbar`, `fileTab` | The ribbon: `full`, `basic` or a layout, and whether File shows (see `@brekquater/paper`). Set from start-up, compared by value. |
| `permissions` | `{ readOnly?, deny? }`: what the user may do (see `@brekquater/paper`). Compared by value; a change applies to the running editor. |
| `document` | `{ data, format?, name?, password? }`. Opened when the editor is ready and whenever a new object is passed; the same object is not reopened. |
| `className`, `style` | The editor fills this element: give it a height. |
| `onReady(editor)` | The editor is running; the `ref` is the same editor. |
| `onError(error)` | Start-up and `document` failures, as `PaperError` (`error.code`). |
| `onChange`, `onSelectionChange`, `onDirty`, `onSave` | The editor's events. The latest callback is called; changing it does not resubscribe. |

The `ref` is the `@brekquater/paper` editor (`export`, `execute`, `load`, `canExecute`, `requestFullscreen`…) while it runs, and
`null` before and after. Unmounting destroys the editor, also when it happens before start-up
finishes; Strict Mode's double mount leaves one editor.

## Build, test, demo

```powershell
cd ..\paper; npm ci; npm run build; cd ..\paper-react
npm ci
npm run typecheck   # strict build + type tests (test/types.tsx, the demo)
npm test            # the component in jsdom against a fake wasm module
npm run example     # bundles examples/react and serves packages/ at http://127.0.0.1:8790/paper-react/examples/react/
```

The demo needs the wasm in `../paper/wasm/` (see `../paper/README.md`).
