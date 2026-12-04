# Browser support and limits

What follows separates what has been **checked** from what is only **expected** from the code.

## Browsers

- **Needs** WebAssembly, ES modules and WebGPU or WebGL 2. The editor draws with wgpu through
  eframe, which uses WebGPU where the browser has it and WebGL 2 otherwise. Without either,
  `createEditor` fails with `init-failed`.
- **Checked:** desktop Chromium (Chrome and Edge), by hand, and headless Chromium in CI (software
  WebGL through SwiftShader).
- **Expected, not yet checked:** current Firefox and Safari (both have WebGL 2).
- **Not checked:** phones and tablets. Touch input, the on-screen keyboard and small screens may
  not work well.

## Download size and start-up

- `paper_web_bg.wasm` is about **70 MB raw, about 15 MB with Brotli** (measured 2026-11-25; the
  interface translations are part of it). **Serve it compressed**: your web server or CDN decides
  what users download.
- The first `createEditor` downloads, compiles and starts it. Later editors on the page reuse it.
  Start-up time hasn't been measured yet (M4).
- Cache it under a versioned path (`/paper/0.1.0-alpha.0/`). The SDK refuses a mismatched version
  with `version-mismatch` ([Versioning](../VERSIONING.md)).

## Bundlers

The SDK loads `paper_web.js` with a run-time `import()` from `assets`, marked so Vite and webpack
leave it to the browser. With webpack (Next.js and others), **set `assets`**: the default location
is resolved from the module's own URL, which webpack replaces at build time.

## Content Security Policy

Checked by reading the code, not yet against a real CSP header. A page that serves Paper from its
own origin needs:

```
script-src 'self' 'wasm-unsafe-eval';
connect-src 'self';
```

- `'wasm-unsafe-eval'` lets the page compile WebAssembly.
- `connect-src` covers fetching `paper_web_bg.wasm`, and `script-src` the module import of
  `paper_web.js`. Add your CDN's origin to both if you serve the files from one.
- The SDK styles its canvas through the DOM (`element.style`), which CSP's `style-src` doesn't
  block. No `eval` or `new Function` is used.

## What stays in the browser

- No network calls besides fetching the SDK's own files (checked by reading the code: update
  checks and font downloads are removed, and the desktop app's language-pack download fails on the
  web before any request). Documents never leave the page unless you send them.
- Nothing is stored in `localStorage`, `IndexedDB` or cookies. Editor preferences last for the
  page's lifetime.
- `author` is display metadata, and `permissions` are not a security boundary: the host
  authenticates users and checks what its server accepts.

## Clipboard

- Copy and paste **carry plain text** on the web. Formatting, tables and pictures copied from Word
  arrive as text. Formatted paste from Word is planned (M4).
- Copying needs a user gesture (Ctrl+C or the ribbon), as browsers require.

## Fonts

- The interface fonts are part of the wasm. Paper downloads no fonts.
- Fonts embedded in a DOCX are used. A document font that is neither embedded nor bundled is drawn
  with a substitute, so line breaks can differ from Word's.

## Accessibility

- **Keyboard:** the editor is fully usable from the keyboard: typing, selection, shortcuts, and
  ribbon KeyTips (Alt).
- **Screen readers: not supported on the web today.** The editor draws on a canvas. Its
  accessibility tree (AccessKit) exists in the engine's UI layer, but eframe's web runner doesn't
  pass it to the browser yet (marked "not currently implemented" in eframe). A screen reader sees
  one canvas. This is the most serious limit for public use, and it is tracked for before 1.0.
- High-contrast and zoom: the editor follows the page's device pixel ratio. Browser zoom works.

## Other known limits

- One document per editor. Several editors per page work, each with its own canvas.
- Printing: export a PDF (`export('pdf')`). There is no in-page print.
- No real-time collaboration (out of scope, see ROADMAP).
- `load` doesn't report what an import couldn't keep yet (`warnings` is empty; M4).
- Engine command ids are experimental until 1.0.
