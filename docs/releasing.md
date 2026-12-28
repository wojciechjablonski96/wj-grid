# Releasing

The version, the changelog and the release come from the commits on `main`; nothing is written by
hand. The jobs are `release`, `publish` and `beta` in [`ci.yml`](../.github/workflows/ci.yml).

## From a commit to npm

1. A pull request is squash-merged. Its title is a
   [Conventional Commit](https://www.conventionalcommits.org/).
2. [release-please](https://github.com/googleapis/release-please-action) opens or updates the
   release pull request: the new version in `projects/wj-grid/package.json`, and
   `projects/wj-grid/CHANGELOG.md`. Only commits that touch `projects/wj-grid` count.
3. Merging that pull request tags `v<version>`, creates the GitHub release, builds the package from
   the tag, attaches it, and publishes the same file on npm.

| Title                                           | Version, while it is 0.x | From 1.0   |
| ----------------------------------------------- | ------------------------ | ---------- |
| `fix: ...`, `perf: ...`                         | patch                    | patch      |
| `feat: ...`                                     | minor                    | minor      |
| `feat!: ...`, or `BREAKING CHANGE:` in the text | minor                    | major      |
| `docs`, `test`, `ci`, `chore`, `refactor`       | no release               | no release |

For 1.0, put `Release-As: 1.0.0` at the end of a commit's message.

CI does not run on the release pull request, because GitHub starts no workflow for what a workflow
opens. It changes only the version and the changelog, and CI runs on `main` before the release.

## Beta

Every push to `main` builds `<next patch>-beta.<run number>` and puts it in the `beta` pre-release
of GitHub. To try it: `gh release download beta -R wojciechjablonski96/wj-grid`, then `npm install`
the file. Betas do not go to npm.

## Set up once on npm

npm trusts the workflow instead of a token
([trusted publishing](https://docs.npmjs.com/trusted-publishers)). That can only be set on a package
that exists, so the first version is published by hand, by the owner of the npm account
`wojciechjablonski`, with two-factor authentication on. Use Node 24: the npm of Node 22 refuses the
lock file.

```bash
npm ci && npm run build:grid
npm login
npm publish ./dist/wj-grid
npx npm@latest trust github @wojciechjablonski/grid --repo wojciechjablonski96/wj-grid --file ci.yml --allow-publish
gh release create v0.0.1 --target "$(git rev-parse HEAD)" --title v0.0.1 --notes "First version on npm."
```

The last command gives release-please the version to start from.

The trust expires if no version is published through it within two days: do this when a release
pull request is ready to be merged. If it has expired, remove it and add it again. Then, in the
package's settings on npmjs.com, ask for two-factor authentication and disallow tokens.

- `publish` must run on a GitHub-hosted runner: npm does not accept self-hosted ones.
- While this repository is private npm makes no provenance statement, and the links to it from the
  page on npm lead nowhere for others.
- Renaming the repository or `ci.yml` breaks the trust: add it again.

## When something goes wrong

- **`publish` failed.** Fix the cause, then re-run the failed job: it publishes the file that
  `release` built. The file is also on the GitHub release, to be published by hand.
- **A bad version is out.** A version on npm cannot be replaced. Revert the commit in a pull request
  titled `fix: ...` and release again; `npm deprecate` the bad version.
