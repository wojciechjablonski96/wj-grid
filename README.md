# wj-grid

`@wojciechjablonski/grid`: a data grid for Angular, with virtual scrolling, accessible by
construction, themeable and translatable. It is not published on npm yet (#298).

| Project | What |
| --- | --- |
| [`wj-grid`](projects/wj-grid/README.md) | The library |
| [`wj-grid-docs`](projects/wj-grid-docs/README.md) | The documentation site; a package of its own |
| [`wj-grid-examples`](projects/wj-grid-examples/README.md) | The live examples of the documentation |
| [`wj-grid-bench`](projects/wj-grid-bench/README.md) | The app that measures the performance |

The [roadmap](docs/analysis/10-wj-grid.md), the [designs](docs/designs/) and the
[decision](docs/analysis/adr/0007-wj-ui-library.md) behind the library are in `docs/`.

## Setup

Node 24 (22.23.4 at least, for the documentation).

```bash
npm ci
npx playwright install chromium            # once: the specs run in a browser
npm ci --prefix projects/wj-grid-docs      # once: only for the documentation
```

## Commands

| Command | What |
| --- | --- |
| `npm test` | Specs of every project (Vitest, in Chromium) |
| `npm run test:scripts` | Tests of `scripts/` |
| `npm run lint` | ESLint and Stylelint |
| `npm run format` | Formats with Prettier; `format:check` only checks |
| `npm run build:grid` | Builds the library into `dist/wj-grid` |
| `npm run api:grid` | Builds the library and updates its public API report |
| `npm run start:docs` | Serves the documentation while it is written |
| `npm run build:docs` | Builds the reference, the examples and the site, and checks its links; needs `build:grid` first |
| `npm run bench:grid` | Builds and runs the benchmark; `bench:grid:serve` serves it, to look at it by hand |

`npm ci` also installs a pre-commit hook that checks the staged files and never rewrites them.

## CI

Every push to `main` and every pull request runs [`ci.yml`](.github/workflows/ci.yml) on
self-hosted runners labelled `podman`; with none online the jobs wait. SonarQube (project `wj-grid`)
runs when the secrets `SONAR_TOKEN` and `SONAR_HOST_URL` are set.

## Releases

release-please keeps a release pull request open; merging it makes the GitHub release and publishes
the package on npm. Every push to `main` also moves the `beta` pre-release. How it works, and what
to set up once on npm: [`docs/releasing.md`](docs/releasing.md).

## History

The grid was developed in the private monorepo `wojciechjablonski96/rota` until 2026-12-27. Its
commits, issues and designs came with it:

- Issues have the numbers they had there. The pull requests could not be moved: each is an issue
  with its old number, its text and comments, and the label `archived pull request`.
- A number that leads nowhere here (`#141`) is an issue of Rota.
- In the designs, `client/` is what is now the root of this repository.
- The commits hold only the files of the grid, so their hashes differ from Rota's, and an old commit
  does not build by itself: the workspace files (`angular.json`, `package.json`…) start here.

## Licence

[MIT](LICENSE)
