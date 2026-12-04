// The front page: what Paper is, the live editor, and where to start.
import Link from '@docusaurus/Link';
import CodeBlock from '@theme/CodeBlock';
import Layout from '@theme/Layout';
import Demo from '../components/Demo';

const FEATURES = [
  ['Private by design', 'Documents stay in the browser. Paper has no server, account or telemetry; your app decides where files go.'],
  ['Real Word files', 'DOCX in and out, with styles, tables, lists, comments and tracked changes. Also .doc, ODT, RTF, HTML and Markdown, plus PDF export.'],
  ['A ribbon users know', 'Pages laid out as they print, with the ribbon, rulers and dialogs people expect from a word processor.'],
  ['Rust, in WebAssembly', 'One engine for the model, layout, formats and rendering, compiled to WebAssembly and drawn on a canvas.'],
];

const GUIDES = [
  ['/docs/guide/quick-start/', 'Quick start', 'Build it, serve it, and mount an editor with plain JavaScript or React.'],
  ['/docs/guide/api/', 'JavaScript API', 'Documents, commands, events, toolbar, permissions and errors.'],
  ['/docs/guide/react/', 'React', 'The <PaperEditor> component: props, ref and lifecycle.'],
  ['/docs/guide/browser-support/', 'Browser support', 'Browsers, download size, CSP, clipboard, fonts, accessibility and limits.'],
];

const EMBED = `import { createEditor } from '@brekquater/paper';

const editor = await createEditor(element, {
  toolbar: 'basic', permissions: { readOnly: false },
});

await editor.load(file);                 // a File, Blob or bytes
editor.on('save', ({ name, bytes }) => store(name, bytes));
editor.execute('format.bold');           // any command, by id
const pdf = await editor.export('pdf');  // Uint8Array`;

export default function Home() {
  return (
    <Layout
      title="Word documents, edited in the browser"
      description="Paper is an embeddable document editor for web apps. Open, edit and save Word documents entirely in the browser: no server, no uploads."
    >
      <main className="paper-home">
        <header className="paper-hero">
          <h1>Word documents, edited in the browser.</h1>
          <p>
            Paper is a document editor you embed in your web app. Open, edit and save DOCX files with a familiar ribbon,
            entirely on the user&apos;s device: no server, no uploads. It is in early alpha: expect rough edges.
          </p>
          <div className="paper-actions">
            <Link className="paper-button paper-button--primary" to="/docs/guide/quick-start/">
              Get started
            </Link>
            <Link className="paper-button" to="/docs/guide/">
              Read the docs
            </Link>
          </div>
        </header>

        <Demo />

        <section className="paper-grid" aria-label="Features">
          {FEATURES.map(([title, text]) => (
            <div key={title} className="paper-card">
              <h2>{title}</h2>
              <span>{text}</span>
            </div>
          ))}
        </section>

        <section className="paper-embed">
          <div>
            <h2>A few lines to embed.</h2>
            <p>
              Give Paper an element, then drive it from your code: open and export documents, choose the toolbar and what
              users may do, and listen for changes. Saves come to your app as events, never as downloads. A React component
              is included.
            </p>
          </div>
          <CodeBlock language="js">{EMBED}</CodeBlock>
        </section>

        <section className="paper-grid" aria-label="Guides">
          {GUIDES.map(([to, title, text]) => (
            <Link key={to} className="paper-card paper-card--link" to={to}>
              <h2>{title}</h2>
              <span>{text}</span>
            </Link>
          ))}
        </section>
      </main>
    </Layout>
  );
}
