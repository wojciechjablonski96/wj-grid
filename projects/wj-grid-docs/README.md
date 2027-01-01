# wj-grid-docs

## Overview

The documentation of `wj-grid` (#297): Markdown pages made into a static site by
[Starlight](https://starlight.astro.build), with the live examples of
[`wj-grid-examples`](../wj-grid-examples/README.md). Design:
[`docs/designs/wj-grid-297-documentation-site.md`](../../docs/designs/wj-grid-297-documentation-site.md).
It is online at <https://wojciechjablonski96.github.io/wj-grid/>, with the last release
([design](../../docs/designs/wj-grid-790-site-online.md)). Publishing it by hand:
[`docs/releasing.md`](../../docs/releasing.md#the-documentation-site).

A package of its own, with its own lock file: the workspace does not install it.

## Running

Astro needs **Node 22.23.4 or later**. Once: `npm ci --prefix projects/wj-grid-docs`.
The reference reads the built grid: run `npm run build:grid` first, and again when its comments change.

- `npm run start:docs`: the site on `http://localhost:4321/wj-grid/`, made again on every change of a
  page or an example. The search works only in the built site.
- `npm run build:docs`: the reference, the examples, the site in `dist/`, and a check of its links
  and of what it loads (`scripts/check-docs.mjs`).
- `npm run build:share-image`: draws `public/share.png`, the picture that a shared link shows, from the
  built site. Nothing notices an old one: draw it again, and commit it, when the look, the title of the
  first page or the `full-grid` example changes.
- `npm run build:readme-pictures`: takes the pictures of the root `README.md` from the examples of the
  built site, light and dark, into `assets/`. Nothing notices old ones either: take them again, look at
  them, and commit them, when the look of the grid or one of their examples changes. The list of the
  pictures is in `scripts/readme-pictures.mjs`.

## The look

Design: [`docs/designs/wj-grid-860-site-identity.md`](../../docs/designs/wj-grid-860-site-identity.md).

- `src/styles/site.css` has the colours and widths. The colours are copies of those of the grid
  (`projects/wj-grid/src/core/styles/_tokens.scss`): when they change there, change them here.
- `public/favicon.svg` is the mark, in the header too.
- The typeface is Hanken Grotesk, from its npm package; its licence is in `public/licenses/`.
- The first page is `src/content/docs/index.mdx`: `Hero.astro` shows `Home.astro` above it, and a
  `<Feature>` is a sentence, a link to its guide, and an example of that guide.

## Writing a page

1. An `.mdx` file in `src/content/docs/`, and its place in the sidebar (`astro.config.mjs`).
2. The parts, in this order: what it is for, the example, how to turn it on, the options that matter,
   keyboard, limits.
3. `<Example name="sort" title="…" height={25} />` shows an example and its files. `name` is its
   folder; `title` names the frame for screen readers; `height` is in rem, enough for all of it. One or
   two per page: each is a running application. For the first page, `bare` leaves out its files, and
   `waits` starts it after the first example, which then shows its grid sooner.
4. Say only what the code does and what was checked.

A link to another page is `../../` and then its address from the root of the site:
`../../rows/sort/`, `../../reference/types/wjgridcolumn/`. It works under any path; one that begins
with `/` leaves the site, and `build:docs` refuses it.

A page that is renamed leaves a redirect in `astro.config.mjs`, as others link to it. Astro does not add
the path of the site to where it leads: write it with `BASE`, from `address.mjs`.

## The reference

`npm run build:reference` writes one page per export of the grid into `src/content/docs/reference/`,
which git ignores. API Extractor reads the types and comments of `dist/wj-grid`
(`projects/wj-grid/api-model.json`), and `scripts/api-model.mjs` the default values from the source.
It fails when an export or a member has no comment, or a `{@link}` leads to nothing. A number of an
issue or decision in brackets, such as `(#283, D2)`, is left out of the page.

## Invariants

- Nothing is loaded from another host: no fonts, no analytics, no cookies. `build:docs` checks the pages
  and the stylesheets.
- The code on a page is the file that runs: it is never copied into the page.

## Known

- axe reports `label-content-name-mismatch` on the search button of Starlight, for the "Ctrl K" it shows.
