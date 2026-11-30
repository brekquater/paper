import { wasm, type WasmEditor } from './loader.js';
import { VERSION } from './version.js';
import type { CommandId } from './commands.js';

export { COMMANDS, type CommandId } from './commands.js';
export { VERSION } from './version.js';

/** Formats `load` takes by name (the same list as `apps/paper-web/src/api.rs`). */
export const IMPORT_FORMATS = ['docx', 'doc', 'odt', 'rtf', 'html', 'mht', 'md', 'txt', 'tex', 'xml'] as const;
/** Formats `export` gives. */
export const EXPORT_FORMATS = ['docx', 'odt', 'rtf', 'html', 'md', 'txt', 'tex', 'pdf'] as const;
export type ImportFormat = (typeof IMPORT_FORMATS)[number];
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export type ErrorCode =
  | 'init-failed'
  | 'version-mismatch'
  | 'invalid-argument'
  | 'unsupported-format'
  | 'malformed-input'
  | 'password-required'
  | 'wrong-password'
  | 'too-large'
  | 'unknown-command'
  | 'permission-denied'
  | 'command-failed'
  | 'export-failed'
  | 'destroyed';

const CODES: readonly string[] = [
  'init-failed', 'version-mismatch', 'invalid-argument', 'unsupported-format', 'malformed-input', 'password-required',
  'wrong-password', 'too-large', 'unknown-command', 'permission-denied', 'command-failed', 'export-failed', 'destroyed',
];

/** Every failure the SDK reports. Messages name files at most, never document content. */
export class PaperError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'PaperError';
    this.code = code;
  }
}

/** A wasm error (with the `code` Rust gave it) as a `PaperError`; `fallback` when it has none. */
function wrap(e: unknown, fallback: ErrorCode): PaperError {
  if (e instanceof PaperError) return e;
  const code = (e as { code?: unknown } | null)?.code;
  const message = e instanceof Error ? e.message : String(e);
  return new PaperError(typeof code === 'string' && CODES.includes(code) ? (code as ErrorCode) : fallback, message, { cause: e });
}

export interface EditorEvents {
  change: { document: number; revision: number };
  selectionchange: { document: number; anchor: unknown; focus: unknown };
  dirty: { dirty: boolean };
  /** File › Save or Save As inside the editor: the host decides where the file goes. */
  save: { name: string; saveAs: boolean; bytes: Uint8Array<ArrayBuffer> };
}

export interface CreateOptions {
  /** `ribbon` (default): the full interface. `pages`: the pages alone, for a host with its own toolbar. */
  ui?: 'ribbon' | 'pages' | undefined;
  /** Where `paper_web.js` and `paper_web_bg.wasm` are served; default: the package's `wasm/` folder. */
  assets?: string | URL | undefined;
  /** The name comments and tracked changes are signed with. Display metadata, not authentication. */
  author?: string | undefined;
  /** The ribbon (with `ui: 'ribbon'`); change it later with `setToolbar`. */
  toolbar?: Toolbar | undefined;
  /** Show the File tab; see `ToolbarOptions`. */
  fileTab?: boolean | undefined;
  /** What the user may do; change it later with `setPermissions`. */
  permissions?: Permissions | undefined;
}

/**
 * What the user may do. Refused commands are greyed out and fail with `permission-denied`.
 * It stops the editor doing what the host disallows; it is not a security boundary.
 */
export interface Permissions {
  /** No command that changes the document runs: reading, selecting, copying and exporting still work. */
  readOnly?: boolean | undefined;
  /** Command ids (`format.bold`) or groups (`review.*`) the user can't run. */
  deny?: readonly (CommandId | `${string}.*`)[] | undefined;
}

/** A Customize Ribbon layout: the tabs in order (hidden or not, custom ones with their groups) and the Quick Access Toolbar. */
export interface RibbonLayout {
  /** Every tab but File, in order; built-in tabs left out come back, shown. */
  tabs?: readonly {
    name: string;
    custom?: boolean | undefined;
    hidden?: boolean | undefined;
    /** Custom groups (after a built-in tab's own). */
    groups?: readonly { name: string; commands: readonly CommandId[] }[] | undefined;
  }[] | undefined;
  qat?: readonly CommandId[] | undefined;
}

/** `full`: the whole ribbon. `basic`: one tab of everyday commands, no File tab. Or your own layout. */
export type Toolbar = 'full' | 'basic' | RibbonLayout;

export interface ToolbarOptions {
  /** Show the File tab (Backstage). Default: yes for `full` and layouts, no for `basic`. */
  fileTab?: boolean | undefined;
}

export interface LoadOptions {
  /** The file's format; default: from the name's extension, then from its content. */
  format?: ImportFormat | undefined;
  /** The name the document gets; default: the `File`'s name, or `document`. */
  name?: string | undefined;
  /** Opens an encrypted Word or OpenDocument file. */
  password?: string | undefined;
}

export interface LoadResult {
  /** Content the import could not keep. Always empty for now: the engine does not report it yet. */
  warnings: string[];
}

export type EditorState = 'ready' | 'destroyed';

export type DocumentInput = Blob | ArrayBuffer | Uint8Array;

/** One editor mounted in a host element. Create it with `createEditor`. */
export class PaperEditor {
  #inner: WasmEditor | null;
  #canvas: HTMLCanvasElement;
  #listeners = new Map<string, Map<(detail: never) => void, (detail: unknown) => void>>();

  /** Formats `load` takes and `export` gives. */
  readonly formats: { readonly import: readonly ImportFormat[]; readonly export: readonly ExportFormat[] };
  /** Engine command ids this build runs (experimental until 1.0). */
  readonly commands: readonly string[];

  /** @internal */
  constructor(inner: WasmEditor, canvas: HTMLCanvasElement, formats: PaperEditor['formats'], commands: readonly string[]) {
    this.#inner = inner;
    this.#canvas = canvas;
    this.formats = formats;
    this.commands = commands;
  }

  get state(): EditorState {
    return this.#inner ? 'ready' : 'destroyed';
  }

  #live(): WasmEditor {
    if (!this.#inner) throw new PaperError('destroyed', 'the editor was destroyed');
    return this.#inner;
  }

  /** Run a command by id. Returns its result. Experimental until 1.0: ids may be renamed. */
  execute(command: CommandId, params?: Record<string, unknown>): unknown {
    const inner = this.#live();
    let out: string;
    try {
      out = inner.execute(command, params === undefined ? '' : JSON.stringify(params));
    } catch (e) {
      throw wrap(e, 'command-failed');
    }
    return out === '' ? null : JSON.parse(out);
  }

  /** Open a document in place of the current one; its unsaved changes are discarded. */
  async load(input: DocumentInput, options: LoadOptions = {}): Promise<LoadResult> {
    this.#live();
    const bytes = await toBytes(input);
    const name = options.name ?? (input instanceof Blob && 'name' in input ? String(input.name) : 'document');
    try {
      this.#live().load(name, bytes, options.format, options.password);
    } catch (e) {
      throw wrap(e, 'malformed-input');
    }
    return { warnings: [] };
  }

  /** The document as a file of `format`. A copy, not a save. */
  async export(format: ExportFormat): Promise<Uint8Array<ArrayBuffer>> {
    const inner = this.#live();
    try {
      return inner.export(format);
    } catch (e) {
      throw wrap(e, 'export-failed');
    }
  }

  /** Listen for `event`. Returns a function that stops listening. */
  on<E extends keyof EditorEvents>(event: E, listener: (detail: EditorEvents[E]) => void): () => void {
    const inner = this.#live();
    let byFn = this.#listeners.get(event);
    if (!byFn) this.#listeners.set(event, (byFn = new Map()));
    if (!byFn.has(listener)) {
      const bound = (detail: unknown) => listener(detail as EditorEvents[E]);
      try {
        inner.on(event, bound);
      } catch (e) {
        throw wrap(e, 'invalid-argument');
      }
      byFn.set(listener, bound);
    }
    return () => this.off(event, listener);
  }

  off<E extends keyof EditorEvents>(event: E, listener: (detail: EditorEvents[E]) => void): void {
    const bound = this.#listeners.get(event)?.get(listener);
    if (!bound) return;
    this.#listeners.get(event)?.delete(listener);
    this.#inner?.off(event, bound);
  }

  /** The name new comments and tracked changes are signed with. */
  setAuthor(name: string): void {
    try {
      this.#live().setAuthor(name);
    } catch (e) {
      throw wrap(e, 'invalid-argument');
    }
  }

  /**
   * Whether `command` can run now, the way the ribbon greys its buttons: it exists, `permissions`
   * allow it and it applies to the selection. For a host toolbar, check it on `selectionchange`.
   */
  canExecute(command: CommandId): boolean {
    return this.#live().canExecute(command);
  }

  /**
   * Show the editor fullscreen (the browser's Fullscreen API on its container); Esc or
   * `document.exitFullscreen()` ends it. The editor resizes with it. Call it from a user gesture.
   */
  async requestFullscreen(): Promise<void> {
    this.#live();
    const el = this.#canvas.parentElement;
    if (!el?.requestFullscreen) throw new PaperError('invalid-argument', 'fullscreen is not available here');
    try {
      await el.requestFullscreen();
    } catch (e) {
      throw new PaperError('invalid-argument', e instanceof Error ? e.message : String(e), { cause: e });
    }
  }

  /** Replace the ribbon. The user's permissions don't limit it. */
  setToolbar(toolbar: Toolbar, options: ToolbarOptions = {}): void {
    const inner = this.#live();
    const [preset, layout] = typeof toolbar === 'string' ? [toolbar, undefined] : ['custom', JSON.stringify(toolbar)];
    try {
      inner.setToolbar(preset, layout, options.fileTab);
    } catch (e) {
      throw wrap(e, 'invalid-argument');
    }
  }

  /** Replace what the user may do. `load` and `export` (the host's) are never limited. */
  setPermissions(permissions: Permissions): void {
    try {
      this.#live().setPermissions(permissions.readOnly ?? false, [...(permissions.deny ?? [])]);
    } catch (e) {
      throw wrap(e, 'invalid-argument');
    }
  }

  /** Stop the editor and remove its canvas. Calling it again does nothing. */
  destroy(): void {
    const inner = this.#inner;
    if (!inner) return;
    this.#inner = null;
    this.#listeners.clear();
    inner.destroy();
    inner.free();
    this.#canvas.remove();
  }
}

async function toBytes(input: DocumentInput): Promise<Uint8Array> {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (typeof Blob !== 'undefined' && input instanceof Blob) return new Uint8Array(await input.arrayBuffer());
  throw new PaperError('invalid-argument', 'a document is a Blob, File, ArrayBuffer or Uint8Array');
}

/**
 * Mount an editor in `container` (any element; the editor fills it). Downloads and starts the
 * wasm on first use; later editors on the page share it.
 */
export async function createEditor(container: Element, options: CreateOptions = {}): Promise<PaperEditor> {
  if (!container || typeof (container as Element).appendChild !== 'function') {
    throw new PaperError('invalid-argument', '`container` is an element');
  }
  const assets = new URL(String(options.assets ?? new URL('../wasm/', import.meta.url)), globalThis.location?.href ?? import.meta.url);
  if (!assets.pathname.endsWith('/')) assets.pathname += '/';
  let mod;
  try {
    mod = await wasm(assets);
  } catch (e) {
    throw new PaperError('init-failed', `Paper's WebAssembly did not load from ${assets.href}`, { cause: e });
  }
  const built = mod.PaperEditor.version?.() ?? 'unknown (older than 0.1.0)';
  if (built !== VERSION) {
    throw new PaperError('version-mismatch', `this SDK is ${VERSION} but the wasm at ${assets.href} is ${built}: serve the files from the same release`);
  }
  const canvas = container.ownerDocument.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;outline:none';
  canvas.tabIndex = 0;
  container.appendChild(canvas);
  let inner: WasmEditor;
  try {
    inner = await mod.PaperEditor.create(canvas, options.ui ?? 'ribbon');
  } catch (e) {
    canvas.remove();
    throw wrap(e, 'init-failed');
  }
  const formats = {
    import: Object.freeze(mod.PaperEditor.importFormats()) as readonly ImportFormat[],
    export: Object.freeze(mod.PaperEditor.exportFormats()) as readonly ExportFormat[],
  };
  const editor = new PaperEditor(inner, canvas, Object.freeze(formats), Object.freeze(mod.PaperEditor.commands()));
  if (options.author !== undefined) editor.setAuthor(options.author);
  if (options.toolbar !== undefined || options.fileTab !== undefined) {
    editor.setToolbar(options.toolbar ?? 'full', { fileTab: options.fileTab });
  }
  if (options.permissions !== undefined) editor.setPermissions(options.permissions);
  return editor;
}
