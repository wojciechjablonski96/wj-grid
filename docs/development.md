# Developing wj-grid

How to set up this repository, what is in it, and where it comes from. To use the grid, start with the
[README](../README.md); to propose a change, read [Contributing](../CONTRIBUTING.md).

## Projects

| Project                                                      | What                                         |
| ------------------------------------------------------------ | -------------------------------------------- |
| [`wj-grid`](../projects/wj-grid/PACKAGE.md)                  | The library                                  |
| [`wj-grid-docs`](../projects/wj-grid-docs/README.md)         | The documentation site; a package of its own |
| [`wj-grid-examples`](../projects/wj-grid-examples/README.md) | The live examples of the documentation       |
| [`wj-grid-bench`](../projects/wj-grid-bench/README.md)       | The app that measures the performance        |

The [roadmap](analysis/10-wj-grid.md), the [designs](designs/README.md) and the
[decision](analysis/adr/0007-grid-library.md) behind the library are in this folder.

## Setup

Node 24 (22.23.4 at least, for the documentation).

```bash
npm ci
npx playwright install chromium            # once: the specs run in a browser
npm ci --prefix projects/wj-grid-docs      # once: only for the documentation
```

## Commands

| Command                         | What                                                                                            |
| ------------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm test`                      | Specs of every project (Vitest, in Chromium)                                                    |
| `npm run test:scripts`          | Tests of `scripts/`                                                                             |
| `npm run lint`                  | ESLint and Stylelint                                                                            |
| `npm run format`                | Formats with Prettier; `format:check` only checks                                               |
| `npm run build:grid`            | Builds the library into `dist/wj-grid`                                                          |
| `npm run api:grid`              | Builds the library and updates its public API report                                            |
| `npm run api:check`             | Fails when the report is not up to date, as CI does; needs `build:grid` first                   |
| `npm run start:docs`            | Serves the documentation while it is written                                                    |
| `npm run build:docs`            | Builds the reference, the examples and the site, and checks its links; needs `build:grid` first |
| `npm run build:share-image`     | Draws the picture that a shared link to the documentation shows; needs `build:docs` first       |
| `npm run build:readme-pictures` | Takes the pictures of the README from the examples, light and dark; needs `build:docs` first    |
| `npm run bench:grid`            | Builds and runs the benchmark; `bench:grid:serve` serves it, to look at it by hand              |

`build:docs` and `bench:grid` run `build:reference`, `build:examples` and `build:bench`; each also runs by itself. The first two read the built grid: run `build:grid` before them.

`npm test` keeps watching the files; `npm test -- --watch=false` runs once, as CI does.

`npm ci` also installs a pre-commit hook that checks the staged files and never rewrites them.

## The code in ten minutes

Angular 22 (signals, no zone in the library; the published package is built with [21](#angular-21)), TypeScript 6, Vitest in a real Chromium, ng-packagr for the
package, Astro with Starlight for the site.

The library has three layers, and lint checks who imports whom: `core/` (types, pure functions, contracts)
knows nothing of the others; each folder of `features/` is one interaction and imports only from `core/`;
`grid/` builds everything and connects it.

What happens when something changes:

1. **The app gives rows and columns.** `ColumnModel` says which columns show, in which order and how wide.
   `RowModel` sorts, filters, searches, groups and cuts the rows, one `computed` per step.
2. **`GridView`** joins them with the scroll position into the rows and cells to render, and `wj-grid.html`
   renders them. Rows out of view are not in the DOM.
3. **The user presses a key.** The host listener gives it to `KeyRouter`, which asks one handler after another.
   The first that knows the key acts: `GridSorting` writes the `sort` model, and step 1 runs again.
4. **The app hears of it** through the model (`sortChange`) and `stateChange`. Cells and rows are different: the
   grid emits what the user asked for (`cellsChange`, `rowsMove`) and the app changes its own rows.

To read it, in this order: `features/sorting/`, a small feature with all the usual parts (port, keys, menu items,
specs); `core/contracts/sorting-port.ts`, what it may touch; the construction block of `grid/wj-grid.ts`, where it
is built; then the [README of the source](../projects/wj-grid/src/README.md), for the rules between the parts.

## Where to look

In `projects/wj-grid/src/`, unless the path says otherwise.

| To change                        | Look at                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------- |
| What a key does                  | "Keyboard contract" and "How to add a key" in the README of the source           |
| An input, a model or an output   | `grid/wj-grid.ts`, then `npm run api:grid`                                       |
| A type the app uses              | `core/model/`, exported from `public-api.ts`                                     |
| A text or an announcement        | `core/i18n/`, in both languages                                                  |
| A colour or a size               | `core/styles/_tokens.scss`, `theme/material.scss`, `start/theme.mdx` of the site |
| Which rows show, and their order | `grid/row-model.ts`, and the pure functions of `core/logic/`                     |
| Which columns show, their width  | `grid/column-model.ts`, `core/logic/`                                            |
| A guide or a live example        | The READMEs of `projects/wj-grid-docs` and `projects/wj-grid-examples`           |
| Why something is the way it is   | [`designs/README.md`](designs/README.md), by feature                             |

## Specs

- A class or a function has its spec beside it. What the user sees and does is in `grid/*.spec.ts`: these render
  a grid and read it by roles, names and focus, with the helpers of `grid/testing/`.
- One file runs in a few seconds:

  ```bash
  npx ng test wj-grid --watch=false --include='**/grid-sorting.spec.ts'
  ```

- `npm test` runs them in Chromium. CI also runs those of `wj-grid` and `wj-grid-examples` in Firefox and in
  WebKit, the engine of Safari. To do it here:

  ```bash
  npx playwright install firefox webkit      # once
  npx ng test wj-grid --watch=false --browsers=FirefoxHeadless   # or WebkitHeadless
  ```

- Smart App Control of Windows 11 blocks these two browsers, because their files are not signed. The specs then
  run in the container image of Playwright, with the version that `package-lock.json` has. From Git Bash, with
  Podman or Docker, on the last commit:

  ```bash
  version=$(node -p "require('./package-lock.json').packages['node_modules/playwright'].version")
  git archive HEAD | podman run --rm -i --ipc=host "mcr.microsoft.com/playwright:v$version-noble" bash -c \
    "mkdir /work && cd /work && tar x && npm ci && npx ng test wj-grid --watch=false --browsers=WebkitHeadless"
  ```

- The rules for writing them are in [`CODING_STANDARDS.md`](../projects/wj-grid/CODING_STANDARDS.md#specs).

## Angular 21

The grid supports Angular 21 and 22 ([design](designs/wj-grid-842-angular-versions.md)). You develop with 22, and
the published package is built with 21.0.0, whose packages are in [`tools/angular-21/`](../tools/angular-21/README.md).
So the library, its specs and the examples must compile with both. The job `package` of CI checks it. To do it
here, on the last commit, in a folder of its own:

```bash
git worktree add --detach ../wj-grid-21 && cd ../wj-grid-21
cp tools/angular-21/package.json tools/angular-21/package-lock.json .
npm ci
npx ng test wj-grid --watch=false
npx ng build wj-grid && npx ng build wj-grid-examples
npx ng test wj-grid-examples --configuration package --watch=false
```

Then, from the repository: `git worktree remove --force ../wj-grid-21` (its `package.json` is changed).

When a new major version of Angular comes out, one `feat` raises the root, `peerDependencies`, the job
`package` in `ci.yml`, the documents that name the versions, and `ignore` in `.github/dependabot.yml` if its packages changed. An old version is dropped only
in a major version of the grid: then `tools/angular-21/` gives way to a folder for the oldest version left.

## CI

Every push to `main` and every pull request runs [`ci.yml`](../.github/workflows/ci.yml) on
GitHub-hosted runners. Never add a self-hosted one: a pull request from a fork would run its code on
that machine. SonarQube (project `wj-grid`) runs when the secrets `SONAR_TOKEN` and `SONAR_HOST_URL`
are set, and a red quality gate fails `build`. Dependabot pull requests and those from forks do not
get them, so it does not run there. The job `browsers` runs the specs in Firefox and in WebKit. The job `package` builds the package as it is published and tries it with Angular 21 and 22. A change of the public API without its report fails `build` too. A ruleset protects `main`: only pull requests, squash-merged, with
a green `ci-ok`. [`site.yml`](../.github/workflows/site.yml) puts the
documentation site online after a release, or [by hand](releasing.md#the-documentation-site).
[`grid-bench-calibrate.yml`](../.github/workflows/grid-bench-calibrate.yml),
started by hand, measures the budgets of the benchmark again. An action is pinned to a commit, with
its version beside it: a tag can be moved to other code. Dependabot updates both.

## Releases

release-please keeps a release pull request open; merging it makes the GitHub release and publishes
the package on npm, then the documentation site. Every push to `main` also moves the `beta` pre-release. How it works, and what
to set up once on npm: [`releasing.md`](releasing.md).

## History

The grid was developed inside a private app until 2026-12-27. Its commits, issues and designs came
with it:

- Issues have the numbers they had there. The pull requests could not be moved: each is an issue
  with its old number, its text and comments, and the label `archived pull request`.
- A number that leads nowhere here (`#141`) is an issue of that app.
- In the designs, `client/` is what is now the root of this repository, and `projects/app/` is the
  app, which is not here.
- The commits hold only the files of the grid, so their hashes differ from the original ones, and an
  old commit does not build by itself: the workspace files (`angular.json`, `package.json`…) start here.
