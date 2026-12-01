# Paper developer guide

Paper is a document editor for web applications: a Rust engine compiled to WebAssembly, drawn on a
canvas, driven from JavaScript. It opens and saves Word documents (DOCX) and keeps comments and
tracked changes. It runs entirely in the browser: no Paper server, account or telemetry.

Status: **alpha (`0.1.0-alpha.0`), not yet published to npm.** Build it from source (below).

| Page | |
|---|---|
| [Quick start](quick-start.md) | Build, serve and mount an editor; plain JavaScript and React |
| [JavaScript API](api.md) | `createEditor` and the editor: documents, commands, events, toolbar, permissions, errors |
| [React](react.md) | `<PaperEditor>`: props, ref, lifecycle |
| [Browser support](browser-support.md) | Browsers, size and serving, CSP, clipboard, fonts, accessibility, known limits |
| [Versioning](../VERSIONING.md) | One version for the wasm, the SDK and the React adapter |
| [Releasing](../RELEASING.md) | Packing, checks, publishing and rolling back |

Try it: the [product page](https://brekquater.github.io/paper/) runs the editor with a sample
document. Examples in the repository: `packages/paper/examples/vanilla` (plain JavaScript) and
`packages/paper-react/examples/react` (React, every option).

Licence: Apache-2.0 (`LICENSE`, `NOTICE`).
