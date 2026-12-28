import { playwright } from '@vitest/browser-playwright';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** The library's own specs that need no Angular, run on the signals of the trial. */
export default defineConfig({
  root: fileURLToPath(new URL('../../../../projects/wj-grid/src', import.meta.url)),
  cacheDir: fileURLToPath(new URL('../../../../node_modules/.vite/spike-796', import.meta.url)),
  resolve: {
    alias: { '@angular/core': fileURLToPath(new URL('./angular-core.ts', import.meta.url)) },
  },
  test: {
    globals: true,
    fsModuleCache: false,
    include: (process.env['SPECS'] ?? '').split(',').filter(Boolean),
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
