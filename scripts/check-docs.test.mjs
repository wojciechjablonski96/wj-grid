import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';

import { problemsIn } from './check-docs.mjs';

let site;

beforeEach(() => {
  site = mkdtempSync(join(tmpdir(), 'check-docs-'));
});

afterEach(() => rmSync(site, { recursive: true }));

function page(path, html) {
  const file = join(site, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

test('accepts links to pages, to their parts, and to other sites', () => {
  page(
    'index.html',
    '<a href="/sort/">a</a> <a href="/sort/#keys">b</a> <a href="https://x.org">c</a>',
  );
  page('sort/index.html', '<h2 id="keys">Keys</h2> <a href="#keys">d</a> <a href="../">e</a>');

  assert.deepEqual(problemsIn(site, []), []);
});

test('finds a link to a page that is not there', () => {
  page('index.html', '<a href="/sorting/">a</a>');

  assert.deepEqual(problemsIn(site, []), ['index.html: /sorting/ leads to no page']);
});

test('finds a link to a part that is not there', () => {
  page('index.html', '<a href="/sort/#keyboard">a</a>');
  page('sort/index.html', '<h2 id="keys">Keys</h2>');

  assert.deepEqual(problemsIn(site, []), [
    'index.html: /sort/#keyboard leads to no part of the page',
  ]);
});

test('finds an example that is not there, and does not read the pages of the examples', () => {
  page('index.html', '<iframe src="/examples/index.html#/sort"></iframe>');
  page('filter/index.html', '<iframe src="/examples/index.html#/filtre"></iframe>');
  page('examples/index.html', '<script src="gone.js"></script>');

  assert.deepEqual(problemsIn(site, ['sort', 'filter']), [
    'filter/index.html: /examples/index.html#/filtre is no example',
  ]);
});

test('tells upper from lower case, and names a link that is not valid', () => {
  page('index.html', '<a href="/Sort/">a</a> <a href="/50%">b</a>');
  page('sort/index.html', '');

  assert.deepEqual(problemsIn(site, []), [
    'index.html: /Sort/ leads to no page',
    'index.html: /50% leads to no page',
  ]);
});

test('a site under a path has its links under it, or relative', () => {
  page(
    'index.html',
    '<a href="/grid/sort/">a</a> <a href="sort/#keys">b</a> <a href="/grid/">c</a>',
  );
  page(
    'sort/index.html',
    '<h2 id="keys">Keys</h2> <a href="../">d</a> <iframe src="/grid/examples/index.html#/sort">',
  );
  page('examples/index.html', '');

  assert.deepEqual(problemsIn(site, ['sort'], '/grid'), []);
});

test('finds a link that leaves the path of the site', () => {
  page('index.html', '<a href="/sort/">a</a> <a href="/grids/sort/">b</a>');
  page('sort/index.html', '<a href="../../sort/">c</a>');

  assert.deepEqual(problemsIn(site, [], '/grid'), [
    'index.html: /sort/ leads to no page',
    'index.html: /grids/sort/ leads to no page',
    'sort/index.html: ../../sort/ leads to no page',
  ]);
});

test('finds an example that is not there in a site under a path', () => {
  page('index.html', '<iframe src="/grid/examples/index.html#/filtre"></iframe>');
  page('examples/index.html', '');

  assert.deepEqual(problemsIn(site, ['filter'], '/grid'), [
    'index.html: /grid/examples/index.html#/filtre is no example',
  ]);
});

test('finds an example outside the path of the site', () => {
  page('index.html', '<iframe src="/examples/index.html#/sort"></iframe>');
  page('examples/index.html', '');

  assert.deepEqual(problemsIn(site, ['sort'], '/grid'), [
    'index.html: /examples/index.html#/sort leads to no page',
  ]);
});
