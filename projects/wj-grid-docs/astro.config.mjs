import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

import { BASE, SITE } from './address.mjs';

/** The generated pages of one kind of export (`scripts/api-pages.mjs`). */
const reference = (label, folder) => ({
  label,
  collapsed: true,
  items: [{ autogenerate: { directory: `reference/${folder}` } }],
});

const meta = (property, content) => ({ tag: 'meta', attrs: { property, content } });

/** The picture of a shared link (`npm run build:share-image`). Its address has to be whole. */
const sharedPicture = [
  meta('og:image', `${SITE}${BASE}/share.png`),
  meta('og:image:width', '1200'),
  meta('og:image:height', '630'),
  meta(
    'og:image:alt',
    'The Angular data grid with pivot, charts and formulas, over a grid of sales in groups',
  ),
];

export default defineConfig({
  site: SITE,
  base: BASE,
  integrations: [
    starlight({
      title: 'wj-grid',
      description: 'An accessible data grid for Angular.',
      favicon: '/favicon.svg',
      logo: { src: './public/favicon.svg' },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/wojciechjablonski96/wj-grid' },
      ],
      head: sharedPicture,
      customCss: ['@fontsource-variable/hanken-grotesk', './src/styles/site.css'],
      components: { Hero: './src/components/Hero.astro' },
      sidebar: [
        {
          label: 'Start',
          items: [
            'start/introduction',
            'start/first-grid',
            'start/theme',
            'start/language',
            'start/stability',
          ],
        },
        {
          label: 'Columns',
          collapsed: true,
          items: [
            'columns/define',
            'columns/size',
            'columns/pin',
            'columns/move',
            'columns/group',
            'columns/choose',
            'columns/calculate',
          ],
        },
        {
          label: 'Rows',
          collapsed: true,
          items: [
            'rows/sort',
            'rows/filter',
            'rows/combined-filter',
            'rows/search',
            'rows/find',
            'rows/select',
            'rows/numbers',
            'rows/group',
            'rows/pivot',
            'rows/tree',
            'rows/details',
            'rows/full-width',
            'rows/pin',
            'rows/move',
            'rows/exchange',
            'rows/height',
            'rows/cards',
          ],
        },
        {
          label: 'Cells',
          collapsed: true,
          items: [
            'cells/template',
            'cells/charts',
            'cells/wrap',
            'cells/span-rows',
            'cells/span-columns',
            'cells/select',
            'cells/chart',
            'cells/copy',
            'cells/color',
            'cells/menu',
            'cells/tooltip',
            'cells/notes',
          ],
        },
        {
          label: 'Editing',
          collapsed: true,
          items: [
            'editing/edit',
            'editing/options',
            'editing/editor',
            'editing/check',
            'editing/formulas',
            'editing/undo',
            'editing/save',
          ],
        },
        {
          label: 'Data',
          collapsed: true,
          items: [
            'data/states',
            'data/pages',
            'data/changing',
            'data/server',
            'data/server-groups',
            'data/server-pivot',
            'data/server-tree',
            'data/many',
            'data/api',
          ],
        },
        {
          label: 'Beside the grid',
          collapsed: true,
          items: ['beside/sort-control', 'beside/status-bar', 'beside/side-panel'],
        },
        {
          label: 'Out of the grid',
          collapsed: true,
          items: ['out/files', 'out/pdf', 'out/print', 'out/state', 'out/language-models'],
        },
        {
          label: 'Accessibility',
          collapsed: true,
          items: ['accessibility/keyboard', 'accessibility/right-to-left', 'accessibility/checks'],
        },
        {
          label: 'Reference',
          collapsed: true,
          items: [
            reference('Components and directives', 'components'),
            reference('Services', 'services'),
            reference('Functions', 'functions'),
            reference('Constants', 'constants'),
            reference('Types', 'types'),
          ],
        },
      ],
    }),
  ],
});
