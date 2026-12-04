/** The wasm-bindgen module's surface the SDK uses (internal: not part of the public API). */
export interface WasmEditor {
  on(event: string, listener: (detail: unknown) => void): void;
  off(event: string, listener: (detail: unknown) => void): void;
  setAuthor(name: string): void;
  setPermissions(readOnly: boolean, deny: string[]): void;
  setToolbar(preset: string, layout?: string, fileTab?: boolean): void;
  canExecute(id: string): boolean;
  execute(command: string, params: string): string;
  load(name: string, bytes: Uint8Array, format?: string, password?: string): string;
  export(format: string): Uint8Array<ArrayBuffer>;
  destroy(): void;
  free(): void;
}

export interface WasmModule {
  PaperEditor: {
    create(canvas: HTMLCanvasElement, ui?: string): Promise<WasmEditor>;
    importFormats(): string[];
    exportFormats(): string[];
    commands(): string[];
    /** Missing in builds older than the version check. */
    version?(): string;
  };
}

export type Loader = (assets: URL) => Promise<WasmModule>;

/** Fetches the wasm-bindgen glue and the `.wasm` from `assets` and starts them. */
const defaultLoader: Loader = async (assets) => {
  // Both comments keep bundlers from rewriting this run-time URL into one of their own module
  // lookups, which fails (webpack: "Cannot find module"). The file is loaded by the browser.
  const glue = await import(/* webpackIgnore: true */ /* @vite-ignore */ new URL('paper_web.js', assets).href);
  await glue.default({ module_or_path: new URL('paper_web_bg.wasm', assets) });
  return glue as WasmModule;
};

let loader: Loader = defaultLoader;
const started = new Map<string, Promise<WasmModule>>();

/** The module served from `assets`, started once per page and shared by every editor. */
export function wasm(assets: URL): Promise<WasmModule> {
  const key = assets.href;
  let p = started.get(key);
  if (!p) {
    p = loader(assets);
    // A failed start can be retried.
    p.catch(() => started.delete(key));
    started.set(key, p);
  }
  return p;
}

/** Tests replace the loader with a fake module. */
export function setLoader(next: Loader | null): void {
  loader = next ?? defaultLoader;
  started.clear();
}
