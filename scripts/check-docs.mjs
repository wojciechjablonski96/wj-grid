// Checks the built documentation of wj-grid (#297, D7): every link and every anchor inside the
// site leads somewhere, and every example a page frames exists.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BASE } from '../projects/wj-grid-docs/address.mjs';

const ATTRIBUTE = /\s(?:href|src)="([^"]*)"/g;
const ID = /\sid="([^"]*)"/g;
const EXAMPLE = /\/examples\/index\.html#\/([^"?]*)$/;
/** The examples are an application: its own pages are not those of the site. */
const EXAMPLES_FOLDER = 'examples/';

/** The files of the site, as paths with `/`: names count with their case, as on a server. */
const filesOf = (site) =>
  new Set(
    readdirSync(site, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(join(site, '/').length))
      .map((path) => path.replaceAll('\\', '/')),
  );

const pagesOf = (files) =>
  [...files].filter((file) => file.endsWith('.html') && !file.startsWith(EXAMPLES_FOLDER));

const matchesIn = (html, pattern) => [...html.matchAll(pattern)].map(([, value]) => value);

const unescaped = (value) => value.replaceAll('&amp;', '&').replaceAll(/&#(?:38|x26);/g, '&');

/** The path a link asks for, from the root of the site; as it is written when it is not valid. */
function decoded(path) {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** The file that a site under `base` serves for the link of a page, or undefined. */
function servedFile(files, page, address, base) {
  if (address === '') {
    return page;
  }
  const root = `${base}/`;
  const folder = address.startsWith('/') ? '/' : posix.join(root, posix.dirname(page));
  const path = posix.join(folder, decoded(address));
  if (!path.startsWith(root)) {
    return undefined;
  }
  const file = path.slice(root.length);
  return [file, posix.join(file, 'index.html')].find((candidate) => files.has(candidate));
}

/**
 * What is wrong in the site built in `site`, one line each; `examples` are the names there are, and
 * `base` is the path the site is served under.
 */
export function problemsIn(site, examples, base = '') {
  const files = filesOf(site);
  const read = (file) => readFileSync(join(site, file), 'utf8');

  function problemOf(page, link) {
    const example = EXAMPLE.exec(link)?.[1];
    if (example !== undefined && !examples.includes(example)) {
      return 'is no example';
    }
    const [address, anchor] = link.split('#');
    const file = servedFile(files, page, address.split('?')[0], base);
    if (!file) {
      return 'leads to no page';
    }
    const isPartOfPage = Boolean(anchor) && example === undefined && file.endsWith('.html');
    return isPartOfPage && !matchesIn(read(file), ID).includes(decoded(anchor))
      ? 'leads to no part of the page'
      : undefined;
  }

  return pagesOf(files).flatMap((page) => {
    const links = matchesIn(read(page), ATTRIBUTE)
      .map(unescaped)
      .filter((link) => !/^([a-z]+:|\/\/)/i.test(link));
    return [...new Set(links)]
      .map((link) => ({ link, problem: problemOf(page, link) }))
      .filter(({ problem }) => problem)
      .map(({ link, problem }) => `${page}: ${link} ${problem}`);
  });
}

/** The names of the examples: the folders with a component of the same name. */
export function exampleNames(app) {
  return readdirSync(app, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(app, entry.name, `${entry.name}.ts`)))
    .map((entry) => entry.name);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const projects = join(dirname(fileURLToPath(import.meta.url)), '..', 'projects');
  const site = join(projects, 'wj-grid-docs', 'dist');
  const examples = exampleNames(join(projects, 'wj-grid-examples', 'src', 'app'));
  const problems = problemsIn(site, examples, BASE);
  console.log(
    problems.join('\n') || `The ${pagesOf(filesOf(site)).length} pages lead where they say.`,
  );
  process.exitCode = problems.length > 0 ? 1 : 0;
}
