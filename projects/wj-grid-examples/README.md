# wj-grid-examples

## Overview

The live examples of the documentation of `wj-grid` (#297): a small Angular app that shows one
example at a time, for a page of the site to frame. Design:
[`docs/designs/wj-grid-297-documentation-site.md`](../../docs/designs/wj-grid-297-documentation-site.md).

## Interface

- One route per example, after the `#`: `#/first-grid`, `#/sort`… (`src/app/routes.ts`).
- `src/styles.scss` is the look around the grids, for every example. All its classes begin with `example-`, so
  that none reaches inside a grid: `example-bar` for buttons and fields over it, `example-note` for a line of text,
  `example-button` for a button in a cell, and `example-badge`, `example-initials` and `example-share` for what a
  cell shows. The site shows the file beside the examples whose template has such a class (#861).
- `data-theme` (`light`, `dark`) on the document chooses the colours; without it they follow the
  system.

## Adding an example

1. A folder in `src/app/` with a component of the same name, and its route in `routes.ts`.
2. One feature, in at most 80 lines without the spec: readers see these files as they are. Only `full-grid`, which has
   them all for the first page of the site, is longer, with a limit of its own (#948, D6).
3. Plain HTML and Angular, only with what Angular 21 has too (#842), and the grid through `@wojciechjablonski/grid-angular`.
   The data is invented and in `src/app/data/`: people, products, orders, sales, sellers, shifts, tasks. Take what fits the
   feature: prices are edited, not people.
4. Files that it loads, such as the icons of a menu, are in `public/`; their address starts from the page:
   `icons/remove.svg`.
5. `examples.spec.ts` opens every route: it shows rows, logs no error, and axe finds nothing, light and
   dark. No button looks as the browser draws it. At the width of a phone nothing is wider than the page and no
   header breaks inside a word, and nothing in a cell is cut at its top or bottom. Add a spec to the folder only for
   what the example does itself.

## Verification

Run:

- `npx ng serve wj-grid-examples`, then `http://localhost:4200/#/sort`
- `npx ng test wj-grid-examples --watch=false`, and `npm run test:scripts` for names and lengths
- `npm run build:examples`, after `npm run build:grid`: it reads the built grid, as an app does
- `npx ng test wj-grid-examples --configuration package --watch=false`: the specs against whatever grid is
  in `dist/wj-grid`. After `npm run build:grid` it is built with Angular 22, not as the published one
