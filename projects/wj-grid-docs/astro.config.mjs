import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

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
        { label: 'Rows', items: ['rows/sort', 'rows/filter'] },
      ],
    }),
  ],
});
