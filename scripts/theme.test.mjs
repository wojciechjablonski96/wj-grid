import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const LIBRARY = new URL('../projects/wj-grid/src/', import.meta.url);
const THEME = new URL('../projects/wj-grid/theme/material.scss', import.meta.url);

/** The elements an app writes in its templates: the public components, without the directives. */
function publicElements() {
  const api = readFileSync(new URL('public-api.ts', LIBRARY), 'utf8');
  return [...api.matchAll(/from '(\.\/(?:features|grid)\/[^']+)'/g)]
    .map(([, path]) => readFileSync(new URL(`${path}.ts`, LIBRARY), 'utf8'))
    .flatMap((source) => [...source.matchAll(/^ {2}selector: '(wj-grid[\w-]*)'/gm)])
    .map(([, selector]) => selector);
}

test('the Material theme reaches every component an app places next to the grid', () => {
  const [, list] = /^((?: {2}wj-grid[\w-]*,?\s+)+)\{/m.exec(readFileSync(THEME, 'utf8'));

  assert.deepEqual(list.trim().split(/,\s*/).toSorted(), [...new Set(publicElements())].toSorted());
});
