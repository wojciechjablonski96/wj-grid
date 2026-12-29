# tools/angular-21

The packages the published grid is built with: Angular 21.0.0, the oldest version the grid accepts. Design:
[`docs/designs/wj-grid-842-angular-versions.md`](../../docs/designs/wj-grid-842-angular-versions.md) (D4, D6).

## Interface

The two files take the place of those of the root, in a checkout that is thrown away:

```bash
cp tools/angular-21/package.json tools/angular-21/package-lock.json .
npm ci
npx ng build wj-grid
npm pack ./dist/wj-grid
```

The jobs `package`, `release` and `beta` of [`ci.yml`](../../.github/workflows/ci.yml) do it. On your own
machine use a `git worktree` ([`docs/development.md`](../../docs/development.md#angular-21)).

## Invariants

- The framework, with its compiler, is exactly the oldest version in the `peerDependencies` of the grid.
- `@angular/build`, `@angular/cli` and `ng-packagr` are the latest of that major version.
- The test tools are those of the root. `playwright` is raised together with it.
- `overrides` gives `@angular/build` the Vitest of this folder: it asks for an older one, with which some specs fail.
- Dependabot opens a pull request only for a vulnerability in a tool.

## Changing it

Edit `package.json`, then run `npm install --package-lock-only` in this folder.
