# M2 design note: the TypeScript core

- Status: Accepted 2026-11-30 (the operator took the recommended answer to each open question)
- Date: 2026-11-30
- Scope: ROADMAP M2. It refines `docs/API_DESIGN.md` against what `apps/paper-web` actually does today.

## What exists (M1)

`apps/paper-web` is a wasm-bindgen class, `PaperEditor`:

- `create(canvas, ui)`, `execute(id, paramsJson) → json`, `load(name, bytes)`, `export(format) → Uint8Array`
- `on`/`off` for `change`, `selectionchange`, `dirty`, `save`
- `setAuthor`, `destroy`

What it lacks:

- **Errors** are plain `Error`s with English messages, and no codes.
- **Loading the wasm** is the host's job: it calls `init()` itself.
- **The host must create the canvas.**
- **No typed list** of formats, events or commands.
- **No signal for lossy imports.** The engine has nothing that reports content it couldn't import, and errors from `engine::io` are strings.

## Principles

1. **Rust first.** Behaviour belongs in `paper-web`, in Rust. The TypeScript layer handles only three things:
   - types
   - loading the wasm
   - turning JavaScript values (`Blob`, `ArrayBuffer`) into bytes

   If something can be decided in Rust (error codes, format lists, validation), it is decided there.
2. **One package.** ADR 0005 allows a package only when it marks a real boundary. M2 needs one, the core. React (M3) is the second.
3. **Importing does nothing.** Importing the module has no side effects and never touches `window`, so it is safe under SSR. The wasm downloads on the first `createEditor` call, and later editors share it.

## Proposed API

```ts
import { createEditor, PaperError } from '@brekquater/paper';

const editor = await createEditor(container, {
  ui: 'ribbon',                 // or 'pages'
  assets: '/static/paper/',     // where paper_web_bg.wasm is served; default: next to the module
  author: 'Ann Lee',            // display metadata only, not authentication
});

await editor.load(file, { format: 'docx' });   // Blob | ArrayBuffer | Uint8Array; format optional if file.name has an extension
const bytes = await editor.export('docx');      // Uint8Array
editor.execute('format.bold');                  // see "Commands"
const off = editor.on('change', (e) => { /* {revision} */ });
off();
editor.destroy();                               // idempotent
```

- **`container` is any element.** The SDK creates the canvas inside it and keeps it sized to the container (`ResizeObserver`). Hosts no longer manage the canvas.
- **States:** `loading → ready → destroyed`, plus `error` when start-up fails. `editor.state` reads the current one. After `destroy`, every call throws `PaperError('destroyed')`, except `destroy` itself, which does nothing.
- **Events:** the four that exist today, typed:
  - `change`
  - `selectionchange`
  - `dirty`
  - `save`, which carries a `Uint8Array`

  `on` returns an unsubscribe function, and `off` remains available. `ready` and `error` are left out: the promise from `createEditor` already reports both.
- **Format types:**
  - Import: `docx`, `doc`, `odt`, `rtf`, `html`, `md`, `tex`, `txt`.
  - Export: `docx`, `odt`, `rtf`, `html`, `md`, `txt`, `pdf`.

  `editor.formats` gives both lists at runtime. The lists come from Rust, and the types are checked against them in a test.

## Errors

`PaperError extends Error`, with `code` and `message`. Rust produces the code: `paper-web` throws `{code, message}`, and the TypeScript wrapper turns it into a `PaperError`. The codes:

| code | when |
|---|---|
| `init-failed` | the wasm won't download or start; no WebGL/WebGPU |
| `unsupported-format` | unknown extension, or `format` isn't supported in that direction |
| `malformed-input` | the import failed to parse |
| `password-required` / `wrong-password` | an encrypted document opened without its password, or with the wrong one |
| `too-large` | over the 512 MiB load limit |
| `unknown-command` / `command-failed` | `execute` |
| `permission-denied` | the host's `permissions` refuse the command (added in M3) |
| `export-failed` | the export failed |
| `destroyed` | a call after `destroy` |

Messages may contain the file name, never document content.

**Lossy imports are left out.** The engine has no warning channel today. Adding one means work in the format readers (DOCX, ODT…), which is M4 work ("document workflows and quality"). The M2 API leaves room for it: `load` will return `{ warnings: [] }` from day one.

## Commands

AGENTS.md wants stable public command names kept separate from engine ids. The proposal:

- **`execute(id, params?)`** takes engine ids, which are listed at runtime in `editor.commands`. They are typed as a `string` union generated from the Rust registry at build time, so a typo is a type error.
- The docs mark the ids **experimental until 1.0**.

The other option is a hand-picked stable set of 20–30 commands now (bold, italic, undo, insert text…), each mapped in one Rust table. That's more work, and it would cut the ~640 commands down to a short list before anyone has used them.

Permissions and read-only mode are left to M3, where the roadmap puts them. Hiding ribbon items is not a security boundary (API_DESIGN.md).

## Work in Rust (`apps/paper-web`)

1. Error objects with codes, replacing `Error(string)`. Codes are picked from where the failure happens: load, export, command or size check.
2. `formats()` and `commands()` getters (the registry already knows its specs).
3. `load(name, bytes, format?)`: an explicit format overrides the extension.
4. `ResizeObserver` sizing and canvas creation, if eframe can do this from Rust. Otherwise about ten lines of TypeScript.
5. Tests: the error codes and format lists, as Rust unit tests.

## Work in TypeScript (`packages/paper/`)

- `src/index.ts`: `createEditor`, the `PaperEditor` wrapper, `PaperError`, the types. About 200 lines.
- **Build:** `tsc` with `strict`. No bundler; the output is ES modules plus `.d.ts` files.
- **The package contains:** `dist/`, the wasm-bindgen glue and `paper_web_bg.wasm`, plus `README.md`, `LICENSE` and `NOTICE`. It is 70 MB raw; hosts should serve the `.wasm` Brotli-compressed (14.7 MB).
- **Tests:**
  - type tests (`tsc --noEmit` on an example)
  - unit tests with `node:test` against a fake wasm module: lifecycle, errors, input conversion
  - a browser test that loads the real wasm, makes two editors, runs load, execute, export and destroy, and checks the error codes
- **Example:** `examples/vanilla/index.html`, using only the public API. This is the M2 exit gate.

## Not in M2

- React (M3)
- permissions and toolbar configuration (M3)
- import warnings (M4)
- publishing to npm (only with the operator's approval)
- translations on demand
- shrinking the wasm

## Decisions (2026-11-30)

1. npm name: `@brekquater/paper` (not published; publishing needs the operator's approval).
2. Commands: engine ids, typed from the Rust registry, documented as experimental until 1.0.
3. Tools: TypeScript (dev only) and Playwright for the browser test.
4. Passwords: `load(file, { password })`; an encrypted document without one fails with
   `password-required`, a wrong one with `wrong-password`.
