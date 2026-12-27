import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const APP = new URL('../projects/wj-grid-examples/src/app/', import.meta.url);
/** The longest an example may be, all its files but the spec (#297, D2). */
const MOST_LINES = 80;

/** The folders with a component of the same name; `data` has none. */
const examples = readdirSync(APP, { withFileTypes: true })
  .filter(
    (entry) => entry.isDirectory() && existsSync(new URL(`${entry.name}/${entry.name}.ts`, APP)),
  )
  .map((entry) => entry.name);

test('every example has a route with the name of its folder', () => {
  const routes = readFileSync(new URL('routes.ts', APP), 'utf8');
  const paths = [...routes.matchAll(/path: '([^']+)'/g)].map(([, path]) => path);

  assert.deepEqual(paths.toSorted(), examples.toSorted());
});

for (const example of examples) {
  test(`${example} is short enough to read`, () => {
    const folder = new URL(`${example}/`, APP);
    const lines = readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.endsWith('.spec.ts'))
      .map(({ name }) => readFileSync(new URL(name, folder), 'utf8').trimEnd().split('\n').length)
      .reduce((sum, count) => sum + count, 0);

    assert.ok(lines <= MOST_LINES, `${lines} lines, at most ${MOST_LINES}`);
  });
}
