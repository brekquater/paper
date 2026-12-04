# React (`@brekquater/paper-react`)

`<PaperEditor>` wraps the [JavaScript API](api.md). React 18 or later; it needs
`@brekquater/paper` of exactly the same version ([Versioning](../VERSIONING.md)).

```tsx
<PaperEditor
  ref={editor}                         // the editor once ready, null before and after
  assets="/paper/0.1.0-alpha.0/"
  author="Ann Lee"
  document={doc}                       // { data, format?, name?, password? }
  toolbar="basic"
  permissions={{ readOnly }}
  style={{ height: 640 }}
  onReady={(ed) => …}
  onError={(e) => …}                   // PaperError: start-up and document failures
  onDirty={({ dirty }) => …}
  onSave={({ name, bytes }) => …}
/>
```

## Props

| Prop | |
|---|---|
| `ui` | `ribbon` (default) or `pages`. Changing it mounts a new editor. |
| `assets` | Where the wasm is served. Changing it mounts a new editor. |
| `author` | The name comments and tracked changes are signed with. |
| `toolbar`, `fileTab` | The ribbon: `full`, `basic` or a layout, and whether File shows. Set from start-up (the full ribbon never flashes), compared by value. |
| `permissions` | `{ readOnly?, deny? }`. Compared by value; a change applies to the running editor. |
| `document` | Opened when the editor is ready and whenever **a new object** is passed. The same object isn't reopened, so keep it in state and don't build it during render. Load failures go to `onError`. |
| `className`, `style` | The editor fills this element: give it a height. |
| `onReady(editor)` | The editor is running. |
| `onError(error)` | A `PaperError` from start-up or from opening `document`. |
| `onChange`, `onSelectionChange`, `onDirty`, `onSave` | The editor's events. The latest callback is called; changing it doesn't resubscribe. |

## The ref

The ref is the [editor](api.md#the-editor) while it runs: `export`, `execute`, `canExecute`,
`load`, `setToolbar`, `setPermissions`, `requestFullscreen`, `on`… It is `null` before start-up and
after unmount.

```tsx
const editor = useRef<PaperEditorInstance | null>(null);
const save = async () => upload(await editor.current!.export('docx'));
```

## Lifecycle

- **Unmounting destroys the editor**, also when it happens before start-up finishes.
- **Strict Mode** mounts, unmounts and mounts again in development; one editor is left.
- **Changing `ui` or `assets`** destroys the editor and mounts a new one; the open document goes
  with it. Pass `document` again or `load` in `onReady`.
- **A host toolbar** (`ui="pages"`): read state with `execute('format.state')` and enable buttons
  with `canExecute` in `onSelectionChange`.

## Server-side rendering

The component renders a `<div>` on the server and starts the editor in an effect, so it runs only in
the browser. Importing the package is safe on the server.

## Example

`packages/paper-react/examples/react` has every option: mount and unmount, ribbon or pages, full or
basic toolbar, read-only, a host Bold button greyed by `canExecute`, fullscreen, open and download.
`npm run example` serves it (it needs the wasm built, see the [quick start](quick-start.md)).
