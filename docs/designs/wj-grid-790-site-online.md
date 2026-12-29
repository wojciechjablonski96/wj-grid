# wj-grid #790: the documentation site online

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm)
- **Date:** 2026-12-29
- **Issue:** [#790](https://github.com/wojciechjablonski96/wj-grid/issues/790)
- **Builds on:** [#297 documentation site](./wj-grid-297-documentation-site.md) (D5, D6, D7, D8)

Code paths are relative to the root of the repository. `start/…` is a page of the site, in `projects/wj-grid-docs/src/content/docs/`.

## Overview

CI builds the documentation site on every pull request, but it is not online. Somebody who finds the package on npm has only the README and the sources of the guides. This design puts the site on GitHub Pages, at `https://wojciechjablonski96.github.io/wj-grid/`. Each release publishes the site of its own tag, so the guides say what the version on npm does.

The site was made for the root of a server, and this address has a path. The links in the pages become relative, so they need no change if the address changes. The path is set in one file (D1).

The owner of the repository gave the go-ahead to make the site public on 2026-12-29.

### What was tried

On `main` at `c470dca`, with the changes of D3: the 161 pages build, and `scripts/check-docs.mjs`, which now knows the path, finds each link and each example under `/wj-grid/`. Served under that path, the site was used in Chromium: links, examples, search, dark theme, the page for a missing address, and a width of 360 px. Before those changes, 313 links of the guides, 2 of the first page and those of the reference would have led out of the site.

## Goals

- The site is public, and a release updates it without work by hand.
- The guides match the latest version on npm.
- A link that would not work at the public address fails CI in its pull request.
- No job that installs or builds has the permission to publish.

## Non-Goals

- A domain of its own. D1 says what it would take.
- The site of old versions (#297, D6), or of what is on `main` and not released (D2).
- A preview of the site for each pull request.
- Tests in Safari itself and on real phones (#840), and with screen readers (#638). The site makes those of #840 easier: it has HTTPS, which the menu of the grid needs to copy to the clipboard.

## Decisions

**D1. GitHub Pages hosts it, at `https://wojciechjablonski96.github.io/wj-grid/`.** It is where the code, the releases and CI are: no other account, no secret to keep, no cost for a public repository.

- `projects/wj-grid-docs/address.mjs` exports `SITE` and `BASE`. `astro.config.mjs` gives them to Astro as `site` and `base`, and `check-docs.mjs` reads `BASE`. With `site`, Starlight also writes the canonical addresses and a sitemap for search engines.
- A domain can come later: a DNS record, the setting of Pages, those two constants, and the links of D5, which GitHub redirects until they are changed.

**D2. The site follows the last release, not `main`.** A guide that shows an input which is not on npm yet costs its reader more than a correction that waits. Two ways lead online:

- **A release.** After the package is on npm, the site is built from the tag and published.
- **By hand.** `site.yml` is started from `main`, with what to publish in its input `ref`: a tag, a branch or a full commit id. It is for the first time, for a correction that cannot wait, and to go back to an earlier site.

This amends #297 (D6), where the site documents what is on the branch.

What may be given by hand:

- **A tag,** from the first release with D3 on. `v0.3.0` and those before have links for the root of a server, and would publish a broken site.
- **`main`,** while no release pull request is open: then it has nothing that npm does not have.
- **A branch,** for a correction while `main` may not be given. It starts from the last tag and has only the correction, which goes to `main` too. Until a tag has D3, it starts from a commit of `main` that has D3 and nothing unreleased.

One rule covers what goes wrong: if the site of a release is missing, for any reason, start `site.yml` by hand with its tag.

The first time is by hand, from `main`. The library, the guides and the examples on `main` are those of `v0.3.0`: only packages of the build changed since.

**D3. The links of the pages are relative.** A guide links to `../../rows/sort/`, no longer to `/rows/sort/`; the reference, which is generated, to `../../types/wjgridcolumn/`; the first page to `start/first-grid/`. Astro adds the path to its own links and files, and the component `Example` already does.

- A link in a guide is `../../` and then the address from the root of the site: `../../rows/sort/`, `../../reference/types/wjgridcolumn/`. Every guide is in the folder of a section, so this is always right.
- `problemsIn` of `check-docs.mjs` takes the path of the site. It resolves a link as a browser does, and refuses one that leaves the path. So `/rows/sort/`, written by habit, fails CI.
- `npm run start:docs` serves the site at `http://localhost:4321/wj-grid/`, as online.

**D4. One workflow, `.github/workflows/site.yml`, builds and publishes.** It takes one input, `ref`, required and without a default, and starts in the two ways of D2: `workflow_call` and `workflow_dispatch`.

| Job      | Permissions                       | What it does                                                                                                                                                                                                                                                                                       |
| :------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build`  | `contents: read`                  | Checks out `ref`, and stops if `projects/wj-grid-docs/address.mjs` is not there: what is older than D3 cannot be published. Then `npm ci`, `build:grid`, `npm ci` of the site, and `build:docs`, which checks the links. Uploads `projects/wj-grid-docs/dist` with `actions/upload-pages-artifact` |
| `deploy` | `pages: write`, `id-token: write` | Publishes the artifact with `actions/deploy-pages`, in the environment `github-pages`                                                                                                                                                                                                              |

- **In `ci.yml`,** a job `site` calls it with the tag, a second output of `release`. It needs `release` and `publish`, and its condition is `!cancelled() && needs.publish.result == 'success'`: without the first half a skipped `bench` would skip it, as the note above `release` says.
- **The job `site` grants** `contents: read`, `pages: write` and `id-token: write`, because a called workflow cannot have more than its caller. In `site.yml` each job takes only its own.
- **The `id-token`.** With this permission a job in `ci.yml` can publish on npm, because npm trusts that workflow. So `deploy` runs no code of the repository or of its packages: no checkout, no install, no build. `publish` follows the same rule.
- **One at a time.** The whole of `site.yml` has the concurrency group `pages`, a fixed name, so that both ways share it. A second run waits for the first and never stops it. Of several that wait, only the last runs.
- **It is not in `ci-ok`,** the one check a pull request needs, because it runs after the merge. The pull request has already run the same build of the site, in the job `build` of `ci.yml`. Only the publishing is new.
- The actions are pinned to a commit, as the others are.

**D5. The documents lead to the site.**

| Where                             | What                                                                                                                                                                                             |
| :-------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`                       | Every link to the sources of the guides becomes a link to the site; the row "Next: documentation site" is removed                                                                                |
| `projects/wj-grid/README.md`      | The same; the sentence that says the site is not online is removed. npm shows it from the next release. Its short form of `start/stability` (#788, D9) stays: who reads it on npm needs it there |
| `projects/wj-grid/package.json`   | `homepage` is the site: npm links to it, from the next release                                                                                                                                   |
| The About of the repository       | The site, in place of the page on npm                                                                                                                                                            |
| `docs/releasing.md`               | The site after a release, what may be given by hand, and the rule for when it is missing                                                                                                         |
| `projects/wj-grid-docs/README.md` | Where the site is, how links and redirects are written, the address of `start:docs`                                                                                                              |
| `docs/development.md`             | The workflow beside `ci.yml`                                                                                                                                                                     |
| `docs/analysis/10-wj-grid.md`     | The site is online                                                                                                                                                                               |
| `docs/designs/README.md`          | Beside #297: D5 and D6 are amended by #790                                                                                                                                                       |

A correction goes with them: "What to change" in `start/stability.md` misses `0.2.0`, the new name of the package.

The README on `main` can link a page that is online only at the next release. This happens when it links a new guide, and lasts until that release.

## Alternatives Considered

- **Follow `main`.** Corrections go online at once, but so do features that npm does not have, and a reader cannot tell. With a note "not released yet" on each, somebody has to add it and take it away.
- **Links from the root, completed by a plugin of the Markdown processor.** The pages would not change. It needs one more package and code of ours, does not reach the HTML that the reference has in its pages nor the first page, and the processor is new in Astro 7.
- **Links that begin with `/wj-grid/`.** Nothing to resolve, but a domain, or the `/v1/` of #297 (D6), would mean changing each of them again.
- **Netlify, Vercel or Cloudflare Pages.** They give previews of pull requests. They need an account, and access to the repository or a secret.
- **A subdomain of the owner's, on GitHub Pages.** The site would be at the root of its server, and most of D3 would not be needed now. It needs a domain, and a `/v1/` would need the relative links anyway.
- **A server of the owner's.** One more thing to keep running and safe.
- **A `gh-pages` branch.** A job would need to write to the repository, and the branch would keep every built site.
- **Publishing in `ci.yml` alone.** Starting it by hand would run all of CI to publish a site, and be one more way to start the workflow that npm trusts.
- **`site.yml` started by hand only, and by a last job of `ci.yml` as a person would.** No other job could ask for the token that npm trusts. But that job needs `actions: write`, and a site that fails does not show in the run of the release.

## Risks

- **The first run by hand publishes `main`,** and later ones can too, by mistake, with features not released. The next release puts it right; the description of the input and `docs/releasing.md` say when `main` may be given.
- **GitHub Pages sees the addresses of the readers,** as any host does. The site itself still sends nothing and sets no cookies (#297, D8).
- **An address that changes breaks bookmarks.** A page that is renamed gets a redirect in `astro.config.mjs` from now on. Astro does not add the path to where it leads, so it is written with `BASE`; the README of the site says so.

## Implementation Plan

One pull request, `docs: the guides and the live examples are online`. It says `Refs #790`, as the issue stays open.

1. The tests, for the path `/wj-grid`, then D3 and `address.mjs`:
   - accepted: `../../rows/sort/#keys`, `/wj-grid/rows/sort/`, and an example with a known name;
   - refused: `/rows/sort/`, `../../../rows/sort/`, `/wj-grid-other/`, and an example with an unknown name;
   - in the reference: the links of a type, a `{@link}` and a member are relative.
2. `site.yml`, and the job and the output in `ci.yml`.
3. The documents of D5.

Around the merge:

1. Just before it, Pages is turned on for the repository, with GitHub Actions as its source.
2. Right after it, the workflow runs by hand from `main`, if no release pull request is open.
3. At the public address, in Chromium: links, live examples, search, light and dark, a missing page in a folder (`/wj-grid/rows/gone/`), and a width of 360 px. The links of both READMEs are opened once: `check-docs` does not read them.
4. The About of the repository.

#790 is closed after the next release, when `site` has run after `publish` and the site shows that version.

## Open Questions

None.
