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
- The other `overrides` raise packages with a known vulnerability, which the tools of Angular 21 ask for in ranges
  without the fixed version (#849). Each goes away when they ask for a fixed one themselves.
- `tar` has no override: with version 8 the `pacote` of the CLI no longer unpacks anything. Building the grid does not
  load it.
- Dependabot opens a pull request only for a vulnerability in a tool. One that raises `@angular/build` or
  `@angular/cli` to 22 is closed, and an override takes its place.
- `scripts/angular-21.test.mjs` (`npm run test:scripts`) fails when one of the three tools is not of the major version
  of the framework (#966).

## Changing it

Edit `package.json`, then run `npm install --package-lock-only` in this folder.
