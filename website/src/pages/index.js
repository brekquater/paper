// The docs site's front page: what Paper is and where to start.
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import Layout from '@theme/Layout';
import ThemedImage from '@theme/ThemedImage';

const CARDS = [
  ['/guide/quick-start/', 'Quick start', 'Build it, serve it, and mount an editor with plain JavaScript or React.'],
  ['/guide/api/', 'JavaScript API', 'Documents, commands, events, toolbar, permissions and errors.'],
  ['/guide/react/', 'React', 'The <PaperEditor> component: props, ref and lifecycle.'],
  ['/guide/browser-support/', 'Browser support', 'Browsers, download size, CSP, clipboard, fonts, accessibility and limits.'],
];

export default function Home() {
  const light = useBaseUrl('logos/paper-mark-light.svg');
  const dark = useBaseUrl('logos/paper-mark-dark.svg');
  return (
    <Layout title="Documentation" description="Documentation for Paper, an embeddable document editor for web applications.">
      <main>
        <header className="paper-hero">
          <ThemedImage alt="" width={72} height={72} sources={{ light, dark }} />
          <h1>Word documents, edited in your web app.</h1>
          <p>
            Paper opens, edits and saves DOCX in the browser: a Rust engine compiled to WebAssembly, with a JavaScript SDK
            and a React component. No Paper server and no uploads. It is in alpha: build it from source for now.
          </p>
          <div className="paper-actions">
            <Link className="paper-button paper-button--primary" to="/guide/quick-start/">
              Get started
            </Link>
            <Link className="paper-button" href="https://brekquater.github.io/paper/">
              Try the editor
            </Link>
          </div>
        </header>
        <section className="paper-cards" aria-label="Guides">
          {CARDS.map(([to, title, text]) => (
            <Link key={to} className="paper-card" to={to}>
              <h2>{title}</h2>
              <span>{text}</span>
            </Link>
          ))}
        </section>
      </main>
    </Layout>
  );
}
