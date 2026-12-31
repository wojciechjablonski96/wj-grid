import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { exampleNames } from './check-docs.mjs';

const APP = new URL('../projects/wj-grid-examples/src/app/', import.meta.url);
const STYLES = new URL('../projects/wj-grid-examples/src/styles.scss', import.meta.url);
const LIBRARY = new URL('../projects/wj-grid/src/', import.meta.url);
/** The longest an example may be, all its files but the spec (#297, D2). */
const MOST_LINES = 80;
/** The one on the first page, whose files nobody is shown, has a limit of its own (#948, D6). */
const MOST_LINES_OF = { 'full-grid': 550 };

const examples = exampleNames(fileURLToPath(APP));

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

    const most = MOST_LINES_OF[example] ?? MOST_LINES;
    assert.ok(lines <= most, `${lines} lines, at most ${most}`);
  });
}

/** The selectors of a stylesheet, also the nested ones, without the at-rules. */
function selectorsOf(scss) {
  const code = scss.replaceAll(/\/\*.*?\*\/|\/\/[^\n]*/gs, '');
  return [...code.matchAll(/([^{};]+)\{/g)]
    .map(([, prelude]) => prelude.trim())
    .filter((prelude) => !prelude.startsWith('@'))
    .flatMap((prelude) => prelude.split(/,(?![^(]*\))/))
    .map((selector) => selector.trim());
}

// The styles of the grid are in a layer, so any rule here would win over them (#861, D1).
test('the styles that the examples share do not reach the grid', () => {
  const selectors = selectorsOf(readFileSync(STYLES, 'utf8'));
  const classes = selectors.flatMap((selector) => selector.match(/\.[a-z][\w-]*/g) ?? []);
  // After `&` only a state: of the page, or of an element with a class of the examples.
  const isKept = (selector) =>
    /^(?::root|body)$|^&[:[][^\s>]*(?:, [^\s>]*)?$|^> (?:legend|label)$|\.example-/.test(selector);

  assert.ok(classes.length > 0);
  assert.deepEqual(
    classes.filter((name) => !name.startsWith('.example-')),
    [],
  );
  assert.deepEqual(
    selectors.filter((selector) => !isKept(selector)),
    [],
  );
});

test('no template of the grid has a class of the examples', () => {
  const templates = readdirSync(LIBRARY, { recursive: true }).filter((file) =>
    file.endsWith('.html'),
  );
  const taken = templates.filter((file) =>
    readFileSync(new URL(file.replaceAll('\\', '/'), LIBRARY), 'utf8').includes('example-'),
  );

  assert.ok(templates.length > 0);
  assert.deepEqual(taken, []);
});
