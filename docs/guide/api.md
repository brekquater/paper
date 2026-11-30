# JavaScript API (`@brekquater/paper`)

Everything here is exported from the package root. Types ship with the package (`dist/index.d.ts`).
Importing the package has no side effects and touches no browser globals, so it is safe to import
during server-side rendering. Call `createEditor` only in the browser.

## `createEditor(container, options?)`

```ts
function createEditor(container: Element, options?: CreateOptions): Promise<PaperEditor>
```

It mounts an editor in `container`: the editor creates a `<canvas>` there and fills it. The first
call downloads and starts the wasm; later calls on the page share it.

| Option | Type | Default | |
|---|---|---|---|
| `ui` | `'ribbon' \| 'pages'` | `'ribbon'` | `ribbon`: the full interface. `pages`: the pages alone, for a host with its own toolbar. |
| `assets` | `string \| URL` | the package's `wasm/` | Where `paper_web.js` and `paper_web_bg.wasm` are served. Relative to the page. |
| `author` | `string` | none | The name comments and tracked changes are signed with (up to 200 characters). Display metadata, not authentication. |
| `toolbar` | `Toolbar` | `'full'` | See [Toolbar](#toolbar). |
| `fileTab` | `boolean` | see Toolbar | Show the File tab. |
| `permissions` | `Permissions` | everything allowed | See [Permissions](#permissions). |

It rejects with a `PaperError`: `init-failed` (the wasm didn't load or start, or there is no
WebGPU or WebGL 2), `version-mismatch` (the wasm is another version), or `invalid-argument`.

## The editor

### Documents

| | |
|---|---|
| `load(input, options?) → Promise<{ warnings: string[] }>` | Opens a document **in place of** the current one; its unsaved changes are discarded. `input` is a `Blob`, `File`, `ArrayBuffer` or `Uint8Array`. Options: `format` (`ImportFormat`; default: from the name's extension, then from the content), `name` (default: the `File`'s name), `password` (an encrypted Word or OpenDocument file). Up to 512 MiB. `warnings` is always empty for now. |
| `export(format) → Promise<Uint8Array>` | The document as a file. A copy, not a save: the document stays as it is. |
| `IMPORT_FORMATS` | `docx`, `doc`, `odt`, `rtf`, `html`, `mht`, `md`, `txt`, `tex`, `xml` (Word XML). Other extensions Word knows (`dotx`, `htm`…) open by name too. |
| `EXPORT_FORMATS` | `docx`, `odt`, `rtf`, `html`, `md`, `txt`, `tex`, `pdf`. |
| `formats` | `{ import, export }`: the lists this build supports. |

**Store DOCX.** It keeps everything Paper supports, comments and tracked changes included
(ADR 0004). HTML, Markdown and plain text are for interchange and lose page layout, sections and
review data.

### Commands

| | |
|---|---|
| `execute(command, params?) → unknown` | Runs a command by id with JSON-able `params`; returns its JSON result. |
| `canExecute(command) → boolean` | Whether it can run now, as the ribbon greys its buttons: it exists, permissions allow it, and it applies to the selection. |
| `commands` | The engine command ids of this build. |
| `COMMANDS`, `CommandId` | The same list as a constant and a type, so a typo is a type error. Interface commands are `ui.*`. |

Command ids are the engine's own (`format.bold`, `text.insert`, `para.bullets`,
`insert.table`…). **They are experimental until 1.0** and may be renamed ([Versioning](../VERSIONING.md)).

```ts
editor.execute('text.insert', { text: 'Hello' });
editor.execute('format.bold');
const state = editor.execute('format.state'); // the formatting at the selection, as JSON
```

### Events

| Event | Detail |
|---|---|
| `change` | `{ document, revision }`: the document changed. |
| `selectionchange` | `{ document, anchor, focus }` |
| `dirty` | `{ dirty }`: unsaved changes appeared or were saved. |
| `save` | `{ name, saveAs, bytes }`: File › Save or Save As inside the editor. Nothing downloads: you decide where the bytes go. `saveAs` says whether the file becomes the document's file. |

`on(event, listener)` returns a function that stops listening; `off(event, listener)` does the
same. Listeners run after the editor's frame, so they may call the editor.

### Toolbar

```ts
type Toolbar = 'full' | 'basic' | RibbonLayout;
editor.setToolbar(toolbar, { fileTab?: boolean });
```

- **`full`**: the whole ribbon.
- **`basic`**: one tab with Clipboard, Font, Paragraph and Insert groups (picture, table, link,
  comment), Undo and Redo above it, every other tab hidden. No File tab.
- **A `RibbonLayout`**: Word's Customize Ribbon. `{ tabs, qat }`: every tab but File in order, each
  `{ name, hidden?, custom?, groups? }`; custom groups hold any commands; `qat` is the Quick Access
  Toolbar. Built-in tabs you leave out come back, shown.
- **`fileTab`**: shows or hides the File tab (Backstage) and the Share button; while it's off,
  nothing opens it. Default: on for `full` and layouts, off for `basic`.
- Limits: built-in groups can't be trimmed one by one, and contextual tabs (Table Design, Picture
  Format…) still come up with the selection. For no ribbon at all, use `ui: 'pages'` and your own
  toolbar (`execute`, `canExecute` on `selectionchange`).

### Permissions

```ts
interface Permissions { readOnly?: boolean; deny?: (CommandId | `${string}.*`)[] }
editor.setPermissions(permissions);
```

- `setPermissions(permissions)` replaces them on the running editor; `createEditor`'s
  `permissions` sets them from the start.
- `readOnly` refuses every command that changes the document. Reading, selecting, copying and
  exporting still work.
- `deny` refuses command ids and groups (`review.*`).
- Refused commands are greyed out in the ribbon and menus and refused from every path (keyboard,
  menus, paste, drag and drop, `execute`) with `permission-denied`.
- Your own `load`, `export` and `setToolbar` are never limited.
- **Not a security boundary.** It keeps the editor from doing what you disallow; anyone can change
  a page's JavaScript. Check on your server whatever you accept.

### Other

| | |
|---|---|
| `setAuthor(name)` | The name new comments and tracked changes are signed with. |
| `requestFullscreen() → Promise<void>` | The browser's fullscreen for the editor's container. Call it from a click; Esc ends it. |
| `state` | `'ready'` or `'destroyed'`. |
| `destroy()` | Stops the editor and removes its canvas. Calling it again does nothing. |
| `VERSION` | This SDK's version. |

## Errors

Every failure is a `PaperError` (`extends Error`) with a `code`. Messages may name a file, never
document content.

| `code` | When |
|---|---|
| `init-failed` | The wasm didn't download or start, or there is no WebGPU or WebGL 2. |
| `version-mismatch` | The wasm build is another version than the SDK. |
| `invalid-argument` | A bad option, event name, toolbar or parameter. |
| `unsupported-format` | A format the call doesn't take, or a file that isn't a document. |
| `malformed-input` | The file couldn't be read as its format. |
| `password-required` / `wrong-password` | An encrypted document opened without its password, or with the wrong one. |
| `too-large` | Over 512 MiB. |
| `unknown-command` | No command with that id. |
| `permission-denied` | `permissions` refuse it. |
| `command-failed` | The command ran and failed (the message says why). |
| `export-failed` | The export failed. |
| `destroyed` | A call after `destroy()`. |
