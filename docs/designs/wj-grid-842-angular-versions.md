# wj-grid #842: the current and the previous major version of Angular

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-29
- **Issue:** [#842](https://github.com/wojciechjablonski96/wj-grid/issues/842)
- **Builds on:** [#788 public API review](./wj-grid-788-public-api-review.md) (D3, D7), [#789 Firefox and WebKit](./wj-grid-789-firefox-and-webkit.md) (D1)

Code paths are relative to the root of the repository. `start/…` is a page of the site, in `projects/wj-grid-docs/src/content/docs/`.

## Overview

The roadmap promises "current and previous major" versions of Angular. The package accepts `^22.2.0` only, so an application with Angular 21 cannot install it. This design makes the promise true: the package accepts Angular 21 and 22, is built with the oldest version it accepts, and CI tries it in both.

It comes before 1.0 because from then on an accepted version can be dropped only in a major version (#788, D7). The rule has to be clear by then.

### Why it is worth it

| Version | Released   | Supported by Angular until | Weekly downloads of `@angular/core` |
| :------ | :--------- | :------------------------- | :---------------------------------- |
| 22      | 2026-06-03 | June 2028                  | 44 %                                |
| 21      | 2025-11-19 | June 2027                  | 22 %                                |
| 20      |            | no longer                  | 10 %                                |

The dates are those of [Angular's release page](https://angular.dev/reference/releases) and the downloads those of npm, both read on 2026-12-29.

### What was tried

In copies of the repository at `47b0a47`, in Chromium. First the whole path of D4 and D5, with the changes of D3:

| What                                                                        | With Angular 21.0.0 | With Angular 22.3.4 |
| :-------------------------------------------------------------------------- | :------------------ | :------------------ |
| Specs of the library, from the sources                                      | 4311 of 4311 pass   | as in CI today      |
| Build of the examples against the package built with 21.0.0                 | passes              | passes              |
| Specs of the examples against that package                                  | 179 of 179 pass     | 179 of 179 pass     |
| npm accepts the packed file, and refuses the same file with peers `^23.0.0` | accepts             | accepts and refuses |
| API Extractor on the types of that package                                  |                     | passes              |

Then, once and by hand:

- With Angular 21.2.28: the specs of the library, and the build and the specs of the examples, pass.
- With Angular 22.0.0: the build and the specs of the examples pass, against the package built with 21.0.0.
- The types of the package compile with `skipLibCheck` off, with TypeScript 5.9.3 and 6.0.3.

A package built with 22 also worked in an application with 21, but Angular does not support that: an application must have the same version of Angular as the one that built the library, or a newer one ([creating libraries](https://angular.dev/tools/libraries/creating-libraries)). How much newer is not promised there. In [angular/angular#65445](https://github.com/angular/angular/issues/65445) a contributor says that a library generally works with its own major version and the next two.

## Goals

- An application with Angular 21 or 22 installs the package, builds and works.
- The package on npm is built in the way Angular supports for both.
- CI fails when a change of the grid breaks either version.
- The documents say which versions are supported, and when one is dropped.

## Non-Goals

- Angular 20: Angular itself no longer supports it.
- Development with Angular 21. The repository, its lint, the benchmark and the site stay on the latest version.
- Firefox and WebKit with Angular 21. The job `browsers` covers what differs between engines, with Angular 22.
- A version of the package for each version of Angular (see [Alternatives](#alternatives-considered)).

## Decisions

### What is supported

**D1. The package accepts `^21.0.0 || ^22.0.0`,** for `@angular/core` and `@angular/common`. So 22.0 and 22.1 are accepted too, which `^22.2.0` left out. TypeScript follows from Angular: 5.9 with 21, 6.0 with 22.

**D2. The rule for the versions to come.** It goes in `start/stability`, in place of what the page says now about dropping a version of Angular. That a newer browser takes a major version stays there.

> The grid supports at least the current major version of Angular and the one before. A new one is added once it is tested, in a minor version of the grid, or in a major one when an old version has to be dropped for it; until then npm refuses to install the two together. A version is dropped only in a major version of the grid, and not before Angular stops supporting it.

- More than two versions can be supported for a time. When Angular 23 comes, 21 stays until the next major version of the grid.
- **When a newer build is needed.** A package built with 21 should work with 21, 22 and 23. For 24 it has to be built with 22 at least, so 21 is dropped first. That takes a major version of the grid, which can add 24 at the same time.
- This holds as long as Angular stops supporting a version before the third one after it comes out. Today it does: one major version a year, each supported for two.

### The code

**D3. Five small changes, none in what the grid does.**

- `tsconfig.json` says `"strict": true`, and `"strictTemplates": true` among the options of Angular. TypeScript 6 and Angular 22 have them on by default; TypeScript 5.9 and Angular 21 do not. Without the second, a build with 21 passes without checking the templates well.
- `projects/wj-grid/src/grid/wj-grid.html` reads `intl.locale()`, and `intl` is private. Angular 22 accepts that and 21 does not, with `strictTemplates` on. The class gets a `protected readonly locale`, marked `@internal`, as `texts` is.
- `projects/wj-grid/src/core/logic/focus-target.ts` passes `focusVisible` with a cast to `FocusOptions`: the DOM types of TypeScript 5.9 do not know it. A comment says when the cast goes away.
- `filters` in `projects/wj-grid/src/grid/wj-grid.ts` is `model<Readonly<Record<string, WjGridColumnFilter>>>({})`, as the other models are written, in place of `model<WjGridFilters>({})`. With the alias, the types built with 21 name `WjGridColumnFilter` through the package, which then imports itself. API Extractor refuses it (`ae-forgotten-export`).

From now on the library, its specs and the examples must compile with Angular 21 too. A live example cannot show what only 22 has.

### The build

**D4. The published package is built with Angular 21.0.0.** The folder `tools/angular-21/` has a `package.json` and a `package-lock.json`. Where the checkout is thrown away, as in CI, they take the place of those of the root:

```bash
cp tools/angular-21/package.json tools/angular-21/package-lock.json .
npm ci
npx ng build wj-grid
npm pack ./dist/wj-grid
```

They must be in the root: Node and TypeScript look for `@angular/core` from the folder of the file that imports it.

- **What the folder installs:**

  | Group                       | Packages                                                                            | Version                                   |
  | :-------------------------- | :---------------------------------------------------------------------------------- | :---------------------------------------- |
  | The framework, the compiler | `@angular/core`, `common`, `compiler`, `compiler-cli`, `platform-browser`, `router` | exactly `21.0.0`, the oldest one accepted |
  | TypeScript                  | `typescript`                                                                        | 5.9.3                                     |
  | The tools                   | `@angular/build`, `@angular/cli`, `ng-packagr`                                      | the latest 21                             |
  | What the specs need         | `vitest`, `@vitest/browser-playwright`, `playwright`, `axe-core`, `rxjs`, `tslib`   | those of the root                         |

  The tools do not change the package: built with those of 21.0.0 or with the latest, its code and its types are the same files.

- **Vitest 5.** `@angular/build` 21 asks for Vitest 4, with which 8 specs fail: Vitest 5 restores the spies between tests, and 4 does not. `"overrides": { "@angular/build": { "vitest": "$vitest" } }` gives it the version of the folder.
- **Who uses it.** `release` runs the four commands in place of `npm ci && npm run build:grid && npm pack ./dist/wj-grid`. In `beta` the first two take the place of `npm ci`, the version is set as today, and the last two follow. Both cache by the lock file of the folder.
- **On one's own machine** the commands would overwrite the files of the root, so they run in a `git worktree`. A publish by hand does the same.
- **`npm run build:grid` stays,** with Angular 22. The API report, the reference and the site read its result. ng-packagr 21 writes the types in another notation (`_angular_core.InputSignal` for `InputSignal`), which would show in the reference. Without the notation, the public parts of the two API reports are the same.

### CI

**D5. A job `package` tries the package, built as it will be published, in both versions.** It runs beside `build`, on every pull request and push to `main`, in Chromium. In this order:

1. The four commands of D4.
2. With 21: npm accepts the packed file (`npm install --no-save --dry-run <file>`), the specs of the library pass, the examples build, and their specs pass against the package.
3. `git restore package.json package-lock.json` and `npm ci`: the root has 22 again, and `dist/wj-grid` is still the package built with 21.
4. With 22: `api-extractor run -c projects/wj-grid/api-model.json` finds no error in the types, npm accepts the packed file, the examples build, and their specs pass against the package.

- **Specs against the package.** The production build of the examples reads `dist/wj-grid` already (#788, D3). Their specs read the sources, and would pass whatever is in the package. A new configuration `package` of `test` in `angular.json` names a new `projects/wj-grid-examples/tsconfig.spec.package.json`, which extends `tsconfig.spec.json` with the `paths` of `tsconfig.package.json`: `npx ng test wj-grid-examples --configuration package --watch=false`.
- **Why the examples run with 22 again.** The compiler of the application finishes the templates of a package, and Angular 22 treats one built before it a little differently: `?.` in a template gives `null` and not `undefined`. The jobs `build` and `browsers` do not see that, as they compile the sources.
- **Browsers.** `npx playwright install --with-deps chromium` runs after each `npm ci`: the two lock files can ask for different versions. The cache has a key of its own, with both lock files in it. Playwright keeps only the browser of the last install, so the cache helps while the two versions are the same.
- **`ci-ok` needs the job from the first day.** #789 asked for five green runs first, because the engines were new to the specs. Here the engine is the one of `build`, and without the job nothing tries what is published. It has `timeout-minutes`, as `browsers` does.
- **Only the two ends are tried,** the oldest version and the one of the root. When 23 comes, 22 is between them: what both 21 and 23 have, 22 has too. The last patches of 21 are not tried either.
- `release` and `beta` build again from the same commit and the same lock file, as they do today.

**D6. Dependabot opens pull requests for `tools/angular-21/` only when a tool has a vulnerability.** The entry in `.github/dependabot.yml` has `open-pull-requests-limit: 0`, which stops the weekly updates and not those for security. It ignores the packages of the framework and `typescript`, by name, and versions `>=22` of `@angular/build`, `@angular/cli` and `ng-packagr`. The rest changes by hand: `playwright` together with the root, the other test tools when the root changes their major version, the framework with D1.

- **Angular 21.0.0 has known vulnerabilities,** fixed in later patches. An application brings its own Angular. The package has no code of the framework, and its templates are compiled only in part: the compiler of the application finishes them. GitHub reports them for the lock file all the same, and the alerts are dismissed with this reason. A flaw in what the compiler writes into the package would be a reason to raise the version.
- **A new major version of Angular in the root is taken by hand,** in a `feat` that also changes `peerDependencies`, CI and the documents. The entry of the root ignores the major versions of `@angular/*`, `angular-eslint` and `ng-packagr`, which today arrive as a `chore`.

### The documents

**D7. Every place says the same.**

| Where                                 | What                                                                                                   |
| :------------------------------------ | :----------------------------------------------------------------------------------------------------- |
| `README.md`                           | The badge and the quick start: Angular 21 or 22                                                        |
| `projects/wj-grid/README.md`          | The versions beside the peers it names                                                                 |
| `start/introduction.md`               | "Angular 21 or 22", in place of "from version 22.2"                                                    |
| `start/stability.md`                  | The rule of D2                                                                                         |
| `docs/development.md`                 | The two versions, the job, how to run the specs with 21, what to do when a new Angular comes out       |
| `docs/releasing.md`                   | The commands of D4, also for a publish by hand; a change of `tools/angular-21/` alone makes no release |
| `docs/analysis/10-wj-grid.md`         | The policy cites this design                                                                           |
| `projects/wj-grid-examples/README.md` | The configuration `package`, which tries whatever is in `dist/wj-grid`; the examples compile with 21   |
| `docs/designs/README.md`              | This design in the index; beside #788, that the choice it left to #298 is made here                    |

## Alternatives Considered

- **Only 22, and correct the roadmap.** It costs nothing now. It leaves out about a fifth of the downloads of Angular for the sake of five small changes, and the work comes back with Angular 23, if the previous version is to be supported then.
- **Build with 22 and accept 21.** It passed the specs. But Angular does not support it, and a later 22 may write what 21 cannot read.
- **Move the repository to 21.** One set of packages instead of two, but the grid would be developed without the current version, and lint, tests and the site would go back.
- **A script that copies the sources beside the packages of 21,** in a folder ignored by git. It would also work in one's own checkout. It needs code, with tests, to do what one `cp` does, and must keep the copies fresh.
- **Accept from 21.2.** Nearer to what is used, but the code gives no reason for it: 21.0.0 passes everything.
- **One package version for each Angular,** as `21.x` and `22.x`. Two lines of releases to keep, for the same code.
- **The packages of 21 in the root under other names** (`npm:@angular/core@21`). The compiler, ng-packagr and the builder look for `@angular/core` by its name.

## Risks

- **Two lock files.** `tools/angular-21/` can stay behind the root. The job `package` then tries with older test tools, or fails; nothing wrong is published.
- **Vitest 5 with `@angular/build` 21** is a pair that Angular does not ask for. It works today. If an update breaks it, only the specs with 21 are touched, not the build of the package.
- **More time in CI.** On the machine of the trial the whole path took two and a half minutes. The job runs beside the others, so a pull request waits longer only if it is the slowest.

## Implementation Plan

One pull request, `feat: the grid works with Angular 21 too`:

1. The changes of D3, with the API report unchanged.
2. `tools/angular-21/`, and the configuration `package` of the examples.
3. The job `package`, `ci-ok`, `release` and `beta`; Dependabot.
4. `peerDependencies` and the documents.

After the merge, the `beta` pre-release is installed in a new application with Angular 21 and in one with 22, made with the CLI, as a user does.

## Open Questions

None.
