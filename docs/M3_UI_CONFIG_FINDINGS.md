# M3 findings: toolbar configuration, permissions, fullscreen

- Status: Accepted 2026-11-30. All four implemented (PR #12): permissions, toolbar presets with a File switch, `requestFullscreen`, `canExecute`
- Date: 2026-11-30
- Scope: the M3 items left after the React adapter (ROADMAP M3): Basic/Advanced presets and toolbar
  configuration, UI visibility separate from command permissions, container sizing and fullscreen.
- Method: reading the source. Nothing here was run in a browser.

## 1. Toolbar configuration: mostly exists already

The engine already has Word's Customize Ribbon model (`crates/engine/src/ribbon.rs`, `RibbonLayout`):

- built-in tabs can be hidden and reordered;
- custom tabs and custom groups can hold **any** registered command;
- the Quick Access Toolbar's commands can be set;
- a saved layout is checked when read: junk, duplicates and unknown commands are dropped, and there
  are size limits.

The command `tools.customizeRibbon` sets it, including the **whole layout in one call**
(`{"layout": {...}}`). The layout lives in the interface's preferences, which stay in memory on the
web. A host can do this today through `execute`; it just isn't typed or documented.

**Limits:**

- **Built-in groups can't be edited.** A built-in tab shows all its groups or is hidden. So a
  "Basic" preset is a custom tab with chosen commands, with the built-in tabs hidden.
- **File (Backstage) is always there** and isn't in the customizable list. An embedded editor
  probably wants it hidden or trimmed: its Open, Save, Print, Options and Share are desktop ideas.
  This needs a small interface change (not checked how big).
- **Contextual tabs** (Table Design, Picture Format…) appear with the selection whatever the layout
  says.
- `ui: 'pages'` (Word's Full Screen View) already hides the whole interface for a host with its own
  toolbar. Such a host can read state with `format.state` (formatting at the selection) and
  `view.state`, on `selectionchange`.

**Proposal:** a `toolbar` option on `createEditor` and the React component:

- `'full'` (default) is today's ribbon.
- `'basic'` is a preset: one custom tab (clipboard, font, paragraph, lists, insert picture and
  table, undo), with the other tabs hidden.
- `'none'` is `ui: 'pages'`.
- `{ layout }` passes a `RibbonLayout` through.

Applied in Rust after start-up with `tools.customizeRibbon`. Separately, find out whether File can
be hidden.

## 2. Permissions: one engine check covers every path

Every way the interface changes a document goes through one function:

- ribbon, shortcuts, context menu, mini toolbar, paste, drag and drop and the input method all go
  through `WordApp::run`, then `execute_user`;
- that ends in `Session::run` → `run_command` (`crates/engine/src/session/run.rs`).

`run_command` already checks, in order: the command exists, its `enabled` check, then **Restrict
Editing** (`protect::check_before`). Word's read-only protection relies on this being the only door.
A search of the interface's direct-manipulation modules (canvas, objects, tables, ink, crop) found
no document edits outside commands. The one direct write, `crop.rs:485`, is test code.

Greying out goes through one function too: the interface's `command_board::gate` asks
`Session::why_disabled`, which runs the same `enabled` and Restrict Editing checks.

**Proposal:** a host policy on the engine session, checked in both places.

- `run_command` refuses a denied command with a new error. The SDK maps it to a new code,
  `permission-denied`.
- `why_disabled` reports it, so its buttons and menu items grey out without any interface change.

The policy is `{ readOnly?: bool, deny?: [id or prefix like "review.*"] }`. `readOnly` denies every
command whose spec says it changes the document (`mutates`), which leaves navigation, selection,
copy and export working.

Like Restrict Editing, this keeps honest users from doing what the host disallows. It is **not a
security boundary**: the host that serves the editor controls it, and the server must still check
what it accepts (API_DESIGN.md).

About 50 lines in `crates/engine`, plus tests through `Session::run` and `why_disabled`.
AGENTS.md §4 allows extending the engine through its own paths; this does not rewrite anything.

**Not covered:** `ui.*` interface commands aren't in the registry. They change views and panes, not
the document (the crop tool edits through `picture.crop`). The policy covers document commands only.

## 3. Sizing and fullscreen

- **Sizing:** done in M2. The SDK's canvas fills its container with CSS, and eframe watches the
  canvas with a `ResizeObserver` (and device-pixel-ratio changes) and resizes itself. Not yet
  checked in a real browser.
- **Fullscreen** means two things:
  - **The browser's fullscreen** for the editor: `editor.requestFullscreen()` calls
    `requestFullscreen()` on the container, and the `ResizeObserver` does the rest. A few lines of
    TypeScript.
  - **Word's Full Screen View** (no chrome): exists as `view.fullScreenView`; `ui: 'pages'` uses it.

## 4. Also worth adding

- `editor.canExecute(id)`, which calls `why_disabled`: a host toolbar can grey out its own buttons
  the way the ribbon does. A one-line binding.

## Suggested order

1. **Permissions.** The engine policy, the `permission-denied` code, a `permissions` option, and a
   React prop. Highest value, and it's the item the roadmap and API_DESIGN.md call out for
   correctness.
2. **The `toolbar` option** with presets. First find out how much hiding File takes.
3. **`requestFullscreen` and `canExecute`.** Small.

Each slice gets Rust tests through `Session::run` and `why_disabled`, plus SDK unit tests. Checking
them in a real browser needs the wasm build (still not run for M2).

## Relation to other work

The uncommitted change in the main checkout removes Mail Merge and the Mailings tab. The ribbon's
`TABS` list there will differ from this branch's; the presets should name tabs from whichever
version lands first.
