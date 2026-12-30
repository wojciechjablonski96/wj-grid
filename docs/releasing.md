# Releasing

The version, the changelog and the release come from the commits on `main`; nothing is written by
hand. The jobs are `release`, `publish`, `site` and `beta` in [`ci.yml`](../.github/workflows/ci.yml).

## From a commit to npm

1. A pull request is squash-merged. Its title is a
   [Conventional Commit](https://www.conventionalcommits.org/).
2. [release-please](https://github.com/googleapis/release-please-action) opens or updates the
   release pull request: the new version in `projects/wj-grid/package.json`, and
   `projects/wj-grid/CHANGELOG.md`. Only commits that touch `projects/wj-grid` count: a change of
   `tools/angular-21/` alone changes the package, and makes no release.
3. Merging that pull request tags `v<version>`, creates the GitHub release, builds the package from
   the tag with Angular 21.0.0 ([why](designs/wj-grid-842-angular-versions.md)), attaches it, and publishes the same file on npm.
4. Then the [documentation site](#the-documentation-site) of that tag goes online.

| Title                                           | Version    |
| ----------------------------------------------- | ---------- |
| `fix: ...`, `perf: ...`                         | patch      |
| `feat: ...`                                     | minor      |
| `feat!: ...`, or `BREAKING CHANGE:` in the text | major      |
| `docs`, `test`, `ci`, `chore`, `refactor`       | no release |

To choose the version by hand, as for 1.0, add this to the text of a **merged** pull request that touches
`projects/wj-grid`, then run the job `release` of its commit on `main` again:

```text
BEGIN_COMMIT_OVERRIDE
feat: the title of the pull request

Release-As: 1.0.0
END_COMMIT_OVERRIDE
```

`Release-As` alone at the end of the text is not read: GitHub adds the co-authors after it, and it is no
longer the footer of the commit.

`main` takes only pull requests with a green `ci-ok`. CI does not start by itself on the release pull
request, because GitHub starts no workflow for what a workflow opens. Close it and reopen it: CI
runs, and it can be merged. Do it again when release-please updates it.

### A change that breaks

- The title has `!`, and the text of the pull request ends with a `BREAKING CHANGE:` footer, after
  the line that closes the issue. The repository puts that text in the squashed commit, and
  release-please copies the footer into the changelog.
- The footer is one paragraph of plain text, without a table. It says what to write instead, as
  pairs: `old` → `new`. It also says which uses the compiler does not find.
- After the merge, read the changelog in the release pull request. To correct an entry, add the
  right message to the text of the **merged** pull request, between `BEGIN_COMMIT_OVERRIDE` and
  `END_COMMIT_OVERRIDE`: release-please reads it the next time it runs. Never edit
  `CHANGELOG.md`.

## Beta

Every push to `main` builds `<next patch>-beta.<run number>` and puts it in the `beta` pre-release
of GitHub. To try it: `gh release download beta -R wojciechjablonski96/wj-grid`, then `npm install`
the file. Betas do not go to npm.

## The documentation site

<https://wojciechjablonski96.github.io/wj-grid/> is the site of the last release, so its guides say what
the version on npm does ([design](designs/wj-grid-790-site-online.md)). The job `site` publishes it after
`publish`, with [`site.yml`](../.github/workflows/site.yml). To do it by hand, start the workflow from
what it has to publish:

```bash
gh workflow run site.yml --ref v1.2.3
```

- **The tag of the last release,** when its site is missing, for any reason. The tags up to `v0.3.0` do
  not have the workflow: their links are for the root of a server.
- **`main`,** to put a correction of the guides online before the next release. Only while no release
  pull request is open: otherwise the guides would describe what npm does not have, and the correction
  waits for that release.

GitHub Pages is turned on in the settings of the repository, with GitHub Actions as its source. Its
environment, `github-pages`, takes deployments only from `main` and from tags `v*`.

## Set up once on npm

npm trusts the workflow instead of a token
([trusted publishing](https://docs.npmjs.com/trusted-publishers)). That can only be set on a package
that exists, so the first version is published by hand, by the owner of the npm account
`wojciechjablonski`, with two-factor authentication on. Use Node 24: the npm of Node 22 refuses the
lock file.

```bash
git worktree add --detach ../wj-grid-publish && cd ../wj-grid-publish
cp tools/angular-21/package.json tools/angular-21/package-lock.json .
npm ci && npx ng build wj-grid
npm login
npm publish ./dist/wj-grid
npx npm@latest trust github @wojciechjablonski/grid-angular --repo wojciechjablonski96/wj-grid --file ci.yml --allow-publish
gh release create v0.0.1 --target "$(git rev-parse HEAD)" --title v0.0.1 --notes "First version on npm."
```

The last command gives release-please the version to start from. Then, from the repository:
`git worktree remove --force ../wj-grid-publish` (its `package.json` is changed).

The trust expires if no version is published through it within two days: do this when a release
pull request is ready to be merged. If it has expired, remove it and add it again. Then, in the
package's settings on npmjs.com, ask for two-factor authentication and disallow tokens.

- `publish` must run on a GitHub-hosted runner: npm does not accept self-hosted ones.
- Renaming the repository or `ci.yml` breaks the trust: add it again.

### The name of the package

Up to `0.1.0` the package was `@wojciechjablonski/grid`. Since #804 it has the name of its framework, so
that the versions for React and Vue can stand beside it (#796, D6). For npm it is a new package: all the
commands above but the last are run again for it, from `main`. The old package is removed from npm
rather than deprecated: only its owner used it. The owner does it by hand, once no project of theirs
installs it any more. It cannot be undone, and the name is not used again:

```bash
npm unpublish @wojciechjablonski/grid --force
```

## When something goes wrong

- **`publish` failed.** Fix the cause, then re-run the failed job: it publishes the file that
  `release` built. The file is also on the GitHub release, to be published by hand; then publish
  the site by hand too.
- **`site` failed.** The package is already on npm. Re-run the failed jobs, or publish the site
  [by hand](#the-documentation-site). After a later release do neither for the older one: it would put the
  older site back.
- **A bad version is out.** A version on npm cannot be replaced. Revert the commit in a pull request
  titled `fix: ...` and release again; `npm deprecate` the bad version.
