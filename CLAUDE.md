# wj-grid

Angular workspace of the data grid `@wojciechjablonski/grid-angular` (`projects/wj-grid`), its documentation
site, live examples and benchmark. Setup and commands: `docs/development.md`.

## Finding your way

- Read `projects/wj-grid/src/README.md` (architecture) and `projects/wj-grid/CODING_STANDARDS.md`
  before changing the library. Most directories have a `README.md` with their interface and
  invariants: read it first, and update it in the same change.
- How the parts work together, and where to look for what: `docs/development.md`.
- Roadmap and open decisions: `docs/analysis/10-wj-grid.md`. One design per issue:
  `docs/designs/wj-grid-<issue>-<slug>.md`, with decisions cited as `(#283, D2)`;
  `docs/designs/README.md` says which design amends which, and what the old names are now.
- Angular and file conventions: `.claude/skills/angular-developer` and
  `.claude/skills/client-conventions`.

## Rules

- The library has no dependency but Angular (`core`, `common`) and `tslib`, and imports nothing from
  the other projects. No code or text from another grid.
- A change of the public API updates its report: `npm run api:grid`.
- A new feature gets a page in `projects/wj-grid-docs` and a live example.
- Documentation, code and commits are in English.

## Workflow

- One GitHub issue per branch: `<issue-number>-<short-slug>` off `main`, and a PR towards `main`
  with `Closes #<issue>` in its text.
- Commits and PR titles are Conventional Commits: `feat: rows are moved by drag`. PRs are
  squash-merged, and the title becomes the entry of the changelog: `fix`, `feat`, `feat!` for a
  breaking change, `docs`, `test`, `ci`, `chore`, `refactor`, `perf`.
- release-please writes the version and `projects/wj-grid/CHANGELOG.md`: never edit them by hand.
  Merging its release PR publishes on npm, for good: only when the user asks (`docs/releasing.md`).
- Merging needs `ci-ok` and SonarQube green (it does not run on Dependabot pull requests).
- One spec file: `npx ng test wj-grid --watch=false --include='**/grid-sorting.spec.ts'`.
- Before committing: `npm run lint`, `npm run format:check`, `npm test -- --watch=false`.

## Plugins

`.claude/settings.json` enables two plugins for the project, and both are mandatory: a feature is
analysed with `egm` and implemented with the right pipeline of `ecc`. This file and the project's
skills win wherever they differ (commit messages, file names).

- `egm`, the analysis. Every feature starts from its design in `docs/designs/`, reviewed with
  `egm:egm-synthesizer` before the PR of the design is merged.
- `ecc`, the implementation. Start its pipeline before writing code, tests first. New features:
  `/ecc:orch-add-feature`, with the merged design as its plan; changes: `/ecc:orch-change-feature`;
  bugs: `/ecc:orch-fix-defect`; refactoring: `/ecc:orch-refine-code`. Reviews of code:
  `ecc:typescript-reviewer`; code rewritten after a review is reviewed again before the merge. Do
  not run the ECC installer here: it copies what the plugin already gives.
