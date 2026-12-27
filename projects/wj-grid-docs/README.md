# wj-grid-docs

## Overview

The documentation of `wj-grid` (#297): Markdown pages made into a static site by
[Starlight](https://starlight.astro.build), with the live examples of
[`wj-grid-examples`](../wj-grid-examples/README.md). Design:
[`docs/designs/wj-grid-297-documentation-site.md`](../../../docs/designs/wj-grid-297-documentation-site.md).
It is not online: that comes with the open-source release (#298).

A package of its own, with its own lock file: neither Rota nor the grid installs it.

## Running

Astro needs **Node 22.23.4 or later**. From `client/`, once: `npm ci --prefix projects/wj-grid-docs`.
The reference reads the built grid: run `npm run build:grid` first, and again when its comments change.

- `npm run start:docs`: the site on `http://localhost:4321`, made again on every change of a page or
  an example. The search works only in the built site.
- `npm run build:docs`: the reference, the examples, the site in `dist/`, and a check of its links
  (`scripts/check-docs.mjs`).

## Writing a page

1. An `.mdx` file in `src/content/docs/`, and its place in the sidebar (`astro.config.mjs`).
2. The parts, in this order: what it is for, the example, how to turn it on, the options that matter,
   keyboard, limits.
3. `<Example name="sort" title="…" height={25} />` shows an example and its files. `name` is its
   folder; `title` names the frame for screen readers; `height` is in rem, enough for all of it.
4. Say only what the code does and what was checked.

## The reference

`npm run build:reference` writes one page per export of the grid into `src/content/docs/reference/`,
which git ignores. API Extractor reads the types and comments of `dist/wj-grid`
(`projects/wj-grid/api-model.json`), and `scripts/api-model.mjs` the default values from the source.
It fails when an export or a member has no comment, or a `{@link}` leads to nothing. A number of an
issue or decision in brackets, such as `(#283, D2)`, is left out of the page.

## Invariants

- Nothing is loaded from another host: no fonts, no analytics, no cookies.
- The code on a page is the file that runs: it is never copied into the page.

## Known

- axe reports `label-content-name-mismatch` on the search button of Starlight, for the "Ctrl K" it shows.
