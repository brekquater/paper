# Quick start

Paper isn't on npm yet: build the WebAssembly and the packages from this repository, then copy them
into your app.

## 1. Build

You need Rust (stable, with the `wasm32-unknown-unknown` target), `wasm-bindgen-cli` 0.2.129 and
Node 22. The build reads two data folders, the translations and the interface fonts (see
`docs/DEVELOPMENT_SETUP.md`). Point `CRAFT_I18N_DIR` and `CRAFT_FONTS_DIR` at them.

```powershell
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.129 --locked
cargo build --profile web-release --target wasm32-unknown-unknown -p paper-web
wasm-bindgen --target web --weak-refs --out-dir packages/paper/wasm target/wasm32-unknown-unknown/web-release/paper_web.wasm
cd packages/paper; npm ci; npm run build
```

The release build takes several minutes. You get `packages/paper/dist/` (the SDK) and
`packages/paper/wasm/` (`paper_web.js` and `paper_web_bg.wasm`, about 70 MB raw).

To install Paper into your app as packages, pack them: `node packages/scripts/pack.mjs` writes
both tarballs to `npm-dist/`, then `npm install npm-dist/brekquater-paper-*.tgz
npm-dist/brekquater-paper-react-*.tgz` in your project. CI also keeps each build's tarballs as the
`npm-packages` artifact.

## 2. Serve the wasm

Copy `packages/paper/wasm/` to your static files, for example `public/paper/0.1.0-alpha.0/`.

- **Compress it.** `paper_web_bg.wasm` is about 70 MB raw and about 15 MB with Brotli. Precompress
  it (`brotli -q 11`) and serve it with `Content-Encoding: br`, or let your CDN do it.
- **Version the path.** The SDK refuses a wasm build of another version (`version-mismatch`), so a
  stale cached file fails loudly. A versioned folder avoids that.
- Serve `.wasm` as `application/wasm`.

## 3. Mount an editor (plain JavaScript)

```html
<div id="editor" style="height: 640px"></div>
<script type="module">
  import { createEditor, PaperError } from '/paper/sdk/index.js'; // packages/paper/dist

  const editor = await createEditor(document.getElementById('editor'), {
    assets: '/paper/0.1.0-alpha.0/',   // where paper_web.js and paper_web_bg.wasm are
    author: 'Ann Lee',                 // signs comments and tracked changes; not authentication
  });

  // Open a file the user picked.
  input.onchange = async () => {
    try {
      await editor.load(input.files[0]);
    } catch (e) {
      if (e instanceof PaperError && e.code === 'password-required') {
        await editor.load(input.files[0], { password: prompt('Password') });
      } else throw e;
    }
  };

  // Save: Paper hands you the bytes; you decide where they go.
  const docx = await editor.export('docx');       // Uint8Array
  editor.on('save', ({ name, bytes }) => upload(name, bytes)); // File › Save inside the editor
</script>
```

The editor fills its container: give the container a height. The first `createEditor` downloads
and starts the wasm; later editors on the page share it. `editor.destroy()` removes it.

## 4. Or with React

Build `packages/paper-react` too (`npm ci; npm run build`), then:

```tsx
import { useRef, useState } from 'react';
import { PaperEditor, type PaperDocument, type PaperEditorInstance } from '@brekquater/paper-react';

export function Editor() {
  const ref = useRef<PaperEditorInstance | null>(null);
  const [doc, setDoc] = useState<PaperDocument>();
  return (
    <>
      <input type="file" onChange={(e) => e.target.files?.[0] && setDoc({ data: e.target.files[0] })} />
      <button onClick={async () => save(await ref.current!.export('docx'))}>Save</button>
      <PaperEditor ref={ref} assets="/paper/0.1.0-alpha.0/" document={doc} style={{ height: 640 }} />
    </>
  );
}
```

See [React](react.md) for every prop.

## 5. Choose what users can do

```ts
const editor = await createEditor(el, {
  toolbar: 'basic',                       // one tab of everyday commands, no File tab
  permissions: { deny: ['review.*'] },    // no comments or tracked-change review
});
editor.setPermissions({ readOnly: true }); // e.g. after the document is submitted
```

Permissions grey out and refuse commands everywhere in the editor. They are **not a security
boundary**: check on your server whatever you accept. See [JavaScript API](api.md).

## Run the examples

```powershell
cd packages/paper; node test/serve.mjs          # http://127.0.0.1:8790/examples/vanilla/
cd packages/paper-react; npm run example        # http://127.0.0.1:8790/paper-react/examples/react/
```

Both need `packages/paper/wasm/` from step 1.
