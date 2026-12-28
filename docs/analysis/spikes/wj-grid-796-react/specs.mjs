/**
 * Runs the library's specs that import nothing of Angular but `@angular/core` on the signals of
 * the trial. Run from the root of the repository: `node docs/analysis/spikes/wj-grid-796-react/specs.mjs`
 */
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = 'projects/wj-grid/src';
const all = globSync(`${src}/**/*.spec.ts`).map((file) => file.replaceAll('\\', '/'));

/** What the spec and all it imports take from Angular. */
async function takenFromAngular(spec) {
  const { metafile } = await build({
    entryPoints: [spec],
    bundle: true,
    write: false,
    metafile: true,
    external: ['@angular/*', 'vitest', 'vitest/*', '@vitest/*'],
    format: 'esm',
    logLevel: 'silent',
    loader: { '.html': 'text', '.scss': 'text', '.css': 'text' },
  });
  const known =
    /^(signal|computed|linkedSignal|untracked|isSignal|isDevMode|DestroyRef|ElementRef|Signal|WritableSignal|TemplateRef)$/;
  const names = new Set();
  for (const file of Object.keys(metafile.inputs)) {
    for (const [, isType, list, from] of readFileSync(file, 'utf8').matchAll(
      /import (type )?\{([^}]*)\} from '(@angular\/[^']+)'/g,
    )) {
      const used = isType ? [] : list.split(',').map((name) => name.trim());
      for (const name of used.filter((each) => each && !each.startsWith('type '))) {
        if (from !== '@angular/core' || !known.test(name)) {
          names.add(name);
        }
      }
    }
  }
  return names;
}

const plain = [];
for (const spec of all) {
  if ((await takenFromAngular(spec)).size === 0) {
    plain.push(spec.slice(src.length + 1));
  }
}
console.log(`${plain.length} of ${all.length} specs need nothing else of Angular`);
console.log(plain.filter((spec) => /^(features|grid)\//.test(spec)).join('\n'));
const run = spawnSync(
  'npx',
  ['vitest', 'run', '--config', fileURLToPath(new URL('./vitest.config.mts', import.meta.url))],
  { stdio: 'inherit', shell: true, env: { ...process.env, SPECS: plain.join(',') } },
);
process.exitCode = run.status ?? 1;
