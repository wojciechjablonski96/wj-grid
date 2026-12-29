import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

import { BASE, SITE } from './address.mjs';

/** The generated pages of one kind of export (`scripts/api-pages.mjs`). */
const reference = (label, folder) => ({
  label,
  collapsed: true,
  items: [{ autogenerate: { directory: `reference/${folder}` } }],
});

export default defineConfig({
  site: SITE,
  base: BASE,
  integrations: [
    starlight({
      title: 'wj-grid',
      description: 'An accessible data grid for Angular.',
      favicon: '/favicon.svg',
      customCss: ['./src/styles/site.css'],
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
          items: [
            'columns/define',
            'columns/size',
            'columns/pin',
            'columns/move',
            'columns/group',
            'columns/choose',
          ],
        },
        {
          label: 'Rows',
          items: [
            'rows/sort',
            'rows/filter',
            'rows/combined-filter',
            'rows/search',
            'rows/select',
            'rows/group',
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
          items: [
            'cells/template',
            'cells/wrap',
            'cells/span-rows',
            'cells/span-columns',
            'cells/select',
            'cells/copy',
            'cells/color',
            'cells/menu',
            'cells/tooltip',
          ],
        },
        {
          label: 'Editing',
          items: [
            'editing/edit',
            'editing/options',
            'editing/editor',
            'editing/check',
            'editing/undo',
            'editing/save',
          ],
        },
        {
          label: 'Data',
          items: [
            'data/states',
            'data/pages',
            'data/changing',
            'data/server',
            'data/server-groups',
            'data/many',
            'data/api',
          ],
        },
        {
          label: 'Beside the grid',
          items: ['beside/sort-control', 'beside/status-bar', 'beside/side-panel'],
        },
        { label: 'Out of the grid', items: ['out/files', 'out/print', 'out/state'] },
        {
          label: 'Accessibility',
          items: ['accessibility/keyboard', 'accessibility/right-to-left', 'accessibility/checks'],
        },
        {
          label: 'Reference',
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
