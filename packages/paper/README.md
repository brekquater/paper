# @brekquater/paper

Paper's document editor for web applications: a typed wrapper around the WebAssembly component
in `apps/paper-web`. Design: `docs/M2_SDK_DESIGN.md`. Status: M2, not published.

```ts
import { createEditor, PaperError } from '@brekquater/paper';

const editor = await createEditor(document.getElementById('editor')!, { author: 'Ann Lee' });
try {
  await editor.load(file);                       // Blob | File | ArrayBuffer | Uint8Array
} catch (e) {
  if (e instanceof PaperError && e.code === 'password-required') {
    await editor.load(file, { password: await askForPassword() });
  }
}
const docx = await editor.export('docx');        // Uint8Array
editor.execute('format.bold');                   // engine command ids: experimental until 1.0
const off = editor.on('save', ({ name, bytes }) => upload(name, bytes));
editor.destroy();
```

- Importing the package does nothing; the wasm downloads on the first `createEditor` and is shared.
- `assets` says where `paper_web.js` and `paper_web_bg.wasm` are served (default: the package's
  `wasm/`). Serve the `.wasm` Brotli-compressed: 70 MB raw, about 15 MB compressed.
- Errors are `PaperError`s with a `code`: `init-failed`, `invalid-argument`, `unsupported-format`,
  `malformed-input`, `password-required`, `wrong-password`, `too-large`, `unknown-command`,
  `permission-denied`, `command-failed`, `export-failed`, `destroyed`.
- `toolbar` (on `createEditor`, or later with `editor.setToolbar`): `'full'` (the whole ribbon,
  default), `'basic'` (one tab: clipboard, font, paragraph, picture, table, link, comment; Undo and
  Redo above it; no File tab) or a `RibbonLayout` (`{ tabs, qat }`: Word's Customize Ribbon, any
  command in custom groups). `fileTab: false` hides File (Backstage) and the Share button; nothing
  then opens it. Built-in groups can't be trimmed, and contextual tabs (Table Design, Picture
  Format…) still come up with the selection. For no ribbon at all, use `ui: 'pages'`.
- `editor.canExecute(id)`: whether a command can run now, as the ribbon greys its buttons
  (permissions, Restrict Editing, the selection). For your own toolbar, check on `selectionchange`.
- `editor.requestFullscreen()`: the browser's fullscreen for the editor's container (call it from a
  click); Esc ends it and the editor resizes with it.
- `permissions: { readOnly?, deny? }` (on `createEditor`, or later with `editor.setPermissions`):
  `readOnly` refuses every command that changes the document; `deny` refuses command ids and
  groups (`review.*`). Refused commands are greyed out in the ribbon and menus, and every path
  (shortcuts, paste, drag and drop, `execute`) is refused with `permission-denied`. `load` and
  `export` are the host's and are never limited. This keeps the editor from doing what the host
  disallows; it is **not a security boundary**: check what your server accepts.
- `load` returns `{ warnings }`, empty until the engine reports content it could not import.

## Build and test

```powershell
npm ci
npm run typecheck   # strict build + type tests (test/types.ts)
npm test            # unit tests against a fake wasm module
```

The browser test runs the real editor in Chromium through `examples/vanilla/`. Build the wasm into
`wasm/` first (with `CRAFT_I18N_DIR` and `CRAFT_FONTS_DIR` set, from the repository root):

```powershell
cargo build --profile web-release --target wasm32-unknown-unknown -p paper-web
& "$env:LOCALAPPDATA\trunkrs\trunk\cache\wasm-bindgen-0.2.129\wasm-bindgen.exe" --target web --weak-refs --out-dir packages\paper\wasm $env:CARGO_TARGET_DIR\wasm32-unknown-unknown\web-release\paper_web.wasm
cd packages\paper; npx playwright install chromium; npm run test:browser
```

`src/commands.ts` is generated from the engine's command registry; after adding or renaming a
command run `PAPER_UPDATE_COMMANDS=1 cargo test -p paper-web commands_ts`.
