# Releasing

How a Paper release is prepared, checked, published and, if needed, withdrawn. **Publishing to npm
and creating GitHub releases are the operator's decisions** (AGENTS.md §10); this checklist
prepares them. Nothing here publishes on its own.

A release is three pieces with one version ([Versioning](VERSIONING.md)): the wasm build
(`paper_web.js`, `paper_web_bg.wasm`), `@brekquater/paper` (which contains that wasm) and
`@brekquater/paper-react`.

## 1. Prepare

1. Start from `master` with CI green, including the `browser` job.
2. Choose the version (`0.1.0-alpha.1`…; prereleases until 1.0) and set it everywhere:
   ```powershell
   cargo xtask version set 0.1.0-alpha.1
   ```
3. Write the changes for users (what changed, what breaks, how to upgrade) in the release PR's
   description. Before 1.0, list renamed or removed command ids.
4. Open the release PR. Its CI must pass, all of it: `gate` (Rust: fmt, clippy, tests, layers,
   assets, wasm check), `sdk`, `sdk-react` and `browser`. The `browser` job builds the wasm, runs
   the SDK and React demo tests in Chromium, packs both packages, installs them in a fresh project
   (types, server render, the editor starting from the installed files) and keeps the tarballs.

## 2. Check the artifact

From the release PR's `browser` job, download the `npm-packages` artifact:

- `brekquater-paper-<version>.tgz`, `brekquater-paper-react-<version>.tgz`
- `SHA256SUMS`, the tarballs' checksums
- `BUILDINFO.json`: the commit, whether the tree was clean, and the rustc, wasm-bindgen, Node and
  npm versions, with each package's size and file count

Check that `BUILDINFO.json` names the release commit with `"dirty": false`, and that the version is
the one you set. **These tarballs are what gets published**; don't rebuild locally for the release.

`packages/scripts/pack.mjs` fails if a tarball lacks `LICENSE`, `NOTICE`, `README.md`, the built
code or (for the core) the wasm, or if it contains sources, tests or examples.

## 3. Publish (operator)

After the PR is merged:

1. Tag the merge commit: `git tag v<version>` and push the tag.
2. Remove `"private": true` from both `package.json` files in that release (they're private so
   nothing is published by accident).
3. Publish the checked tarballs, core first:
   ```powershell
   npm publish brekquater-paper-<version>.tgz --tag alpha --access public
   npm publish brekquater-paper-react-<version>.tgz --tag alpha --access public
   ```
   Prereleases go under the `alpha` dist-tag, never `latest`.
4. Create the GitHub release for the tag: the notes, the two tarballs, `SHA256SUMS` and
   `BUILDINFO.json`.
5. Check: install both into an empty project from npm and open the quick start's page.

## 4. Roll back

A release is never overwritten: npm doesn't allow reusing a version, and hosts may have cached the
wasm under its versioned path.

- **A bad release:** publish the fix as the next version. Point the `alpha` tag back at the last
  good version (`npm dist-tag add @brekquater/paper@<good> alpha`, the same for paper-react), and
  deprecate the bad one with the reason:
  `npm deprecate @brekquater/paper@<bad> "<what is wrong>; use <good>"`.
- **Within 72 hours, if it must disappear** (a leaked secret, licence problem): `npm unpublish
  @brekquater/paper@<bad>` (npm's rules apply). Also delete the GitHub release assets.
- **Hosts serving the wasm themselves** keep each version under its own path, so going back is
  pointing `assets` and the SDK import at the previous version together. The SDK's version check
  (`version-mismatch`) catches a half-done rollback.
- Documents aren't affected: they are DOCX, not tied to a Paper version.

## Not decided yet

- **Toolchain pinning.** CI builds with the latest stable Rust, and `BUILDINFO.json` records which
  one. Pinning it (`rust-toolchain.toml`) would make the wasm reproducible across machines but makes
  every local build install that toolchain. Decide before the first public release.
- **Signing and provenance.** `npm publish --provenance` from GitHub Actions, once publishing moves
  into CI.
- **A CDN copy** of the wasm per version.
