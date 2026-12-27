# wj-grid

Angular workspace of the data grid `@wojciechjablonski/grid` (`projects/wj-grid`), its documentation
site, live examples and benchmark. Setup and commands: `docs/development.md`.

## Finding your way

- Read `projects/wj-grid/src/README.md` (architecture) and `projects/wj-grid/CODING_STANDARDS.md`
  before changing the library. Most directories have a `README.md` with their interface and
  invariants: read it first, and update it in the same change.
- Roadmap and open decisions: `docs/analysis/10-wj-grid.md`. One design per issue:
  `docs/designs/wj-grid-<issue>-<slug>.md`, with decisions cited as `(#283, D2)`.
- Angular and file conventions: `.claude/skills/angular-developer` and
  `.claude/skills/client-conventions`.

## Rules

- The library has no dependency but Angular (`core`, `common`) and `tslib`, and imports nothing from
  the other projects. No code or text from another grid.
- A change of the public API updates its report: `npm run api:grid`.
- A new feature gets a page in `projects/wj-grid-docs` and a live example.
- Documentation, code and commits are in English.

## Workflow

- One GitHub issue per branch: `<issue-number>-<short-slug>` off `main`, and a PR towards `main`.
- Commit messages start with the issue number: `#289 rows are moved by drag`.
- Merging needs `ci-ok` green, and SonarQube once it is set up.
- Before committing: `npm run lint`, `npm run format:check`, `npm test`.
