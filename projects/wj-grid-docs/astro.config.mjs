import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

/** The generated pages of one kind of export (`scripts/api-pages.mjs`). */
const reference = (label, folder) => ({
  label,
  collapsed: true,
  items: [{ autogenerate: { directory: `reference/${folder}` } }],
});

export default defineConfig({
  integrations: [
    starlight({
      title: 'wj-grid',
      description: 'An accessible data grid for Angular.',
      favicon: '/favicon.svg',
      customCss: ['./src/styles/site.css'],
      sidebar: [
        {
          label: 'Start',
          items: ['start/introduction', 'start/first-grid', 'start/theme', 'start/language'],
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
