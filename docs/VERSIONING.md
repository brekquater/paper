# Versioning

Paper ships as three pieces that must match: the WebAssembly build (`paper_web.js` and
`paper_web_bg.wasm`), the SDK (`@brekquater/paper`) and the React adapter
(`@brekquater/paper-react`).

## The rule (0.x, before 1.0)

**One version for everything.** The Cargo workspace, both npm packages and the wasm build always
carry the same version (`0.1.0-alpha.0` now). Releases are prereleases (`-alpha.N`, `-beta.N`)
until 1.0, and any release may break the API; the changelog says how.

- **The SDK checks it.** `createEditor` asks the wasm build for its version and refuses a different
  one with `PaperError` code `version-mismatch`, before anything mounts. The message names both
  versions and the URL the wasm came from. Mixed files usually mean a CDN or a cache serving an
  old `paper_web_bg.wasm` next to a new SDK; serve each release's files under a versioned path
  (`/paper/0.1.0-alpha.0/`) and set `assets` to it.
- **The React adapter pins the core.** `@brekquater/paper-react` declares a peer dependency on
  exactly its own version of `@brekquater/paper`.
- **Engine command ids** (`execute`, `canExecute`, toolbar layouts, `deny` lists) are experimental
  until 1.0: they may be renamed in any release. The TypeScript types follow the build, so a
  renamed id is a type error after upgrading.
- **Documents are not versioned with Paper.** Paper stores DOCX (ADR 0004). A document saved by
  one version opens in any other; there is no Paper document format to migrate.

## Changing the version

```powershell
cargo xtask version set 0.1.0-alpha.1
```

This sets the workspace version and refreshes `Cargo.lock`. It also moves the same number into
both packages' `package.json` and `package-lock.json`, the React package's peer dependency, and
the SDK's `VERSION` (`packages/paper/src/version.ts`). The `xtask` test `every_version_agrees` and
the SDK test `VERSION is the package version` fail if any of them drift.

## After 1.0 (not decided)

Semantic versioning for the npm API, with the wasm build still matched exactly to its SDK
version. Whether minor SDK versions may load a newer wasm build is decided at 1.0, not before.
