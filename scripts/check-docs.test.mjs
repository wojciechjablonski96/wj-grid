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

test('reads the address of an example that waits for the first one', () => {
  page(
    'index.html',
    '<iframe data-src="/examples/index.html#/sort"></iframe> <iframe data-src="/examples/index.html#/filtre"></iframe> <iframe data-src="//x.org"></iframe>',
  );
  page('examples/index.html', '');

  assert.deepEqual(problemsIn(site, ['sort']), [
    'index.html: /examples/index.html#/filtre is no example',
    'index.html loads //x.org, from another host',
  ]);
});

test('finds an example outside the path of the site', () => {
  page('index.html', '<iframe src="/examples/index.html#/sort"></iframe>');
  page('examples/index.html', '');

  assert.deepEqual(problemsIn(site, ['sort'], '/grid'), [
    'index.html: /examples/index.html#/sort leads to no page',
  ]);
});

test('finds what a page loads from another host', () => {
  page(
    'index.html',
    `<link rel="stylesheet" href="https://x.org/a.css"> <link rel="preconnect" href="//x.org">
     <img alt="a > b" src="https://x.org/a.png"> <script src="http://x.org/a.js"></script>`,
  );

  assert.deepEqual(problemsIn(site, []), [
    'index.html loads https://x.org/a.css, from another host',
    'index.html loads //x.org, from another host',
    'index.html loads https://x.org/a.png, from another host',
    'index.html loads http://x.org/a.js, from another host',
  ]);
});

test('accepts links that load nothing, and addresses in the code a page shows', () => {
  page(
    'index.html',
    `<link rel="canonical" href="https://x.org/"> <link rel="alternate" href="https://x.org/it/">
     <img src="data:image/png;base64,AA"> <code>&lt;img src="https://x.org/a.png"&gt;</code>`,
  );

  assert.deepEqual(problemsIn(site, []), []);
});

test('finds what a stylesheet loads from another host, those of the examples too', () => {
  page('a.css', '@import "https://x.org/b.css"; a { src: url(//x.org/c.woff2) }');
  page('examples/b.css', "a { background: url( 'https://x.org/d.png' ) }");
  page(
    'c.css',
    `@import './d.css'; a { background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'>") }
     b { background: url(/e.png) }`,
  );

  assert.deepEqual(
    problemsIn(site, []).toSorted((a, b) => a.localeCompare(b)),
    [
      'a.css loads //x.org/c.woff2, from another host',
      'a.css loads https://x.org/b.css, from another host',
      'examples/b.css loads https://x.org/d.png, from another host',
    ],
  );
});

test('the picture of a page is a file of the site, under its public address', () => {
  const picture = (address) => `<meta property="og:image" content="${address}"/>`;
  page('share.png', '');
  page('index.html', picture('https://me.org/grid/share.png'));
  page('a.html', picture('https://me.org/grid/gone.png'));
  page('b.html', picture('/grid/share.png'));
  page('c.html', picture('https://me.org.evil.org/grid/share.png'));

  assert.deepEqual(problemsIn(site, [], '/grid', 'https://me.org'), [
    'a.html has the picture https://me.org/grid/gone.png, which is not a file of the site',
    'b.html has the picture /grid/share.png, which is not a file of the site',
    'c.html has the picture https://me.org.evil.org/grid/share.png, which is not a file of the site',
  ]);
});

test('finds a stylesheet that another one loads with url()', () => {
  page('a.css', '@import url("https://x.org/a.css"); @import url( //x.org/b.css );');

  assert.deepEqual(problemsIn(site, []), [
    'a.css loads https://x.org/a.css, from another host',
    'a.css loads //x.org/b.css, from another host',
  ]);
});

test('finds what the styles in a page load, and what the page of the examples does', () => {
  page(
    'index.html',
    `<style>a { mask: url("data:image/svg+xml,<svg>"); background: url(https://x.org/a.png) }</style>
     <p style="background: url(&quot;https://x.org/b.png&quot;)"></p> <code>url(https://x.org/c.png)</code>`,
  );
  page('examples/index.html', '<link rel="stylesheet" href="https://x.org/a.css">');

  assert.deepEqual(
    problemsIn(site, []).toSorted((a, b) => a.localeCompare(b)),
    [
      'examples/index.html loads https://x.org/a.css, from another host',
      'index.html loads https://x.org/a.png, from another host',
      'index.html loads https://x.org/b.png, from another host',
    ],
  );
});
