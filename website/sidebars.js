/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
export default {
  docs: [
    { type: 'doc', id: 'guide/README', label: 'Overview' },
    {
      type: 'category',
      label: 'Build with Paper',
      collapsed: false,
      items: ['guide/quick-start', 'guide/api', 'guide/react', 'guide/browser-support'],
    },
    { type: 'category', label: 'Releases', collapsed: false, items: ['VERSIONING', 'RELEASING'] },
  ],
};
