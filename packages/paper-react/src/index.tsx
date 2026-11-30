import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties } from 'react';
import {
  createEditor,
  PaperError,
  type PaperEditor as Editor,
  type CreateOptions,
  type DocumentInput,
  type EditorEvents,
  type LoadOptions,
  type Permissions,
} from '@brekquater/paper';

export type { Editor as PaperEditorInstance, Permissions };

/** A document for the editor to open. A new object opens it again; the same object does nothing. */
export interface PaperDocument extends LoadOptions {
  data: DocumentInput;
}

export interface PaperEditorProps {
  /** `ribbon` (default) or `pages`. Changing it mounts a new editor. */
  ui?: CreateOptions['ui'] | undefined;
  /** Where the wasm is served. Changing it mounts a new editor. */
  assets?: string | undefined;
  /** The name comments and tracked changes are signed with. */
  author?: string | undefined;
  /** What the user may do (`readOnly`, `deny`); changes apply to the running editor. */
  permissions?: Permissions | undefined;
  /** Opened once the editor is ready, and again whenever a new object is passed. */
  document?: PaperDocument | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  onReady?: ((editor: Editor) => void) | undefined;
  /** Start-up and `document` load failures (`error.code` says which). */
  onError?: ((error: PaperError) => void) | undefined;
  onChange?: ((e: EditorEvents['change']) => void) | undefined;
  onSelectionChange?: ((e: EditorEvents['selectionchange']) => void) | undefined;
  onDirty?: ((e: EditorEvents['dirty']) => void) | undefined;
  /** File › Save inside the editor: the host decides where the file goes. */
  onSave?: ((e: EditorEvents['save']) => void) | undefined;
}

const EVENT_PROPS = {
  change: 'onChange',
  selectionchange: 'onSelectionChange',
  dirty: 'onDirty',
  save: 'onSave',
} as const satisfies Record<keyof EditorEvents, keyof PaperEditorProps>;

const asPaperError = (e: unknown): PaperError =>
  e instanceof PaperError ? e : new PaperError('init-failed', e instanceof Error ? e.message : String(e), { cause: e });

/**
 * Paper's editor as a React component. It fills its element (give that a height). The ref is the
 * editor once it is ready (`null` before and after); use it to `export`, `execute` and `load`.
 */
export const PaperEditor = forwardRef<Editor | null, PaperEditorProps>(function PaperEditor(props, ref) {
  const { ui, assets, author, permissions, document, className, style } = props;
  const box = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  // The latest callbacks, read when an event fires: changing them never remounts or resubscribes.
  const latest = useRef(props);
  latest.current = props;

  useImperativeHandle(ref, () => editor as Editor, [editor]);

  // Mount on (ui, assets); destroy on unmount, including one that comes before start-up finishes.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let live: Editor | null = null;
    let cancelled = false;
    createEditor(el, { ui: ui ?? 'ribbon', ...(assets === undefined ? {} : { assets }) }).then(
      (ed) => {
        if (cancelled) return ed.destroy();
        live = ed;
        for (const [event, prop] of Object.entries(EVENT_PROPS) as [keyof EditorEvents, (typeof EVENT_PROPS)[keyof EditorEvents]][]) {
          ed.on(event, (detail) => (latest.current[prop] as ((d: unknown) => void) | undefined)?.(detail));
        }
        setEditor(ed);
        latest.current.onReady?.(ed);
      },
      (e) => {
        if (!cancelled) latest.current.onError?.(asPaperError(e));
      },
    );
    return () => {
      cancelled = true;
      live?.destroy();
      setEditor(null);
    };
  }, [ui, assets]);

  useEffect(() => {
    if (editor && author !== undefined) editor.setAuthor(author);
  }, [editor, author]);

  // By value: a new object with the same rules doesn't reapply them.
  const permissionsKey = permissions === undefined ? undefined : JSON.stringify([permissions.readOnly ?? false, permissions.deny ?? []]);
  useEffect(() => {
    if (editor && permissions !== undefined) editor.setPermissions(permissions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, permissionsKey]);

  useEffect(() => {
    if (!editor || !document) return;
    const { data, ...options } = document;
    editor.load(data, options).catch((e) => latest.current.onError?.(asPaperError(e)));
  }, [editor, document]);

  return <div ref={box} className={className} style={{ position: 'relative', ...style }} />;
});
