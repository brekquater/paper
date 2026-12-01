// Paper's documentation site. The pages are the Markdown in ../docs (one source: the repository
// shows the same files), themed with the brand kit (../paper-brand-assets). Published under
// /paper/docs/ next to the product page (.github/workflows/pages.yml).
import { themes } from 'prism-react-renderer';

const REPO = 'https://github.com/brekquater/paper';

/** @type {import('@docusaurus/types').Config} */
export default {
  title: 'Paper',
  tagline: 'An embeddable document editor for web applications.',
  url: 'https://brekquater.github.io',
  baseUrl: '/paper/docs/',
  trailingSlash: true,
  organizationName: 'brekquater',
  projectName: 'paper',
  favicon: 'favicons/favicon.svg',
  // A broken link or anchor fails the build, so CI catches it.
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  markdown: {
    // `.md` is plain CommonMark (not MDX), so `<canvas>` and `<PaperEditor>` in text stay text.
    format: 'detect',
    hooks: { onBrokenMarkdownLinks: 'throw' },
  },
  // The brand kit, served as it is (logos, favicons, social image).
  staticDirectories: ['../paper-brand-assets'],
  i18n: { defaultLocale: 'en', locales: ['en'] },
  presets: [
    [
      'classic',
      {
        docs: {
          path: '../docs',
          include: ['guide/**/*.md', 'VERSIONING.md', 'RELEASING.md'],
          routeBasePath: '/',
          sidebarPath: './sidebars.js',
          editUrl: `${REPO}/edit/master/docs/`,
        },
        blog: false,
        theme: { customCss: './src/css/paper.css' },
      },
    ],
  ],
  themeConfig: {
    image: 'social/paper-social-preview.png',
    colorMode: { respectPrefersColorScheme: true },
    navbar: {
      title: 'Paper',
      logo: { alt: 'Paper', src: 'logos/paper-mark-light.svg', srcDark: 'logos/paper-mark-dark.svg' },
      items: [
        { type: 'docSidebar', sidebarId: 'docs', position: 'left', label: 'Guide' },
        { to: '/guide/api/', label: 'API', position: 'left' },
        // The product page with the live editor, outside this site.
        { href: 'https://brekquater.github.io/paper/', label: 'Try it', position: 'right' },
        { href: REPO, label: 'GitHub', position: 'right' },
      ],
    },
    footer: {
      links: [
        {
          title: 'Guide',
          items: [
            { label: 'Quick start', to: '/guide/quick-start/' },
            { label: 'JavaScript API', to: '/guide/api/' },
            { label: 'React', to: '/guide/react/' },
          ],
        },
        {
          title: 'Project',
          items: [
            { label: 'GitHub', href: REPO },
            { label: 'Licence (Apache-2.0)', href: `${REPO}/blob/master/LICENSE` },
            { label: 'Notices', href: `${REPO}/blob/master/NOTICE` },
          ],
        },
      ],
      copyright: '© 2026 Brekquater · Paper is Apache-2.0',
    },
    prism: {
      theme: themes.vsDark,
      darkTheme: themes.vsDark,
      additionalLanguages: ['powershell'],
    },
  },
};
