# Contributing to wj-grid

Thank you for your help. A good report of a problem is worth as much as code.

## Ask, report, propose

- **A question:** [Discussions](https://github.com/wojciechjablonski96/wj-grid/discussions/categories/q-a).
  Look first in the [guides](https://wojciechjablonski96.github.io/wj-grid/).
- **A bug or an idea:** [open an issue](https://github.com/wojciechjablonski96/wj-grid/issues/new/choose).
  The form asks for what is needed to work on it.
- **A vulnerability:** never in public. See [SECURITY.md](SECURITY.md).

Pivot tables, charts, formulas and PDF export are out of scope, on purpose. The
[roadmap](docs/analysis/10-wj-grid.md) says what is planned.

## Change the code

1. **Start from an issue.** For a small fix, open the pull request at once. For a feature or a change of the
   public API, wait for an answer in the issue before you write code: it needs a
   [design](docs/designs/README.md) first, and may not fit the grid.
2. **Set up** the repository as in [Developing wj-grid](docs/development.md#setup). The same page explains
   [the code in ten minutes](docs/development.md#the-code-in-ten-minutes) and
   [where to look](docs/development.md#where-to-look).
3. **Write the spec first.** A fix starts from a spec that fails without it. The rules for the code are in
   [CODING_STANDARDS.md](projects/wj-grid/CODING_STANDARDS.md).
4. **Update what describes it:** the README of the directory; for a feature, a guide and a live example; for a
   change of the public API, its report (`npm run api:grid`).
5. **Check it,** as CI does:

   ```bash
   npm run lint
   npm run format:check
   npm test -- --watch=false
   npm run test:scripts
   ```

Three rules have no exception:

- The library depends only on Angular (`core`, `common`) and `tslib`.
- No code or text comes from another grid.
- What the mouse does, the keyboard does too.

## Open the pull request

- Its **title** is a [Conventional Commit](https://www.conventionalcommits.org/), such as
  `fix: the menu closes with Escape`. It becomes an entry of the changelog, and decides
  [the next version](docs/releasing.md#from-a-commit-to-npm).
- Its **text** becomes the message of the commit on `main`. Say what changes and why, and close the issue
  with `Closes #123`. Never write the version or `CHANGELOG.md` by hand.
- It is merged when the check `ci-ok` is green and the review is done. The analysis of SonarQube does not run on
  a pull request from a fork: its absence is not an error of yours.

## Sign your commits off

Contributions are under the [MIT licence](LICENSE) of the project. There is no agreement to sign. Instead, a
`Signed-off-by` line in each commit says that you wrote the code, or may give it, in the words of the
[Developer Certificate of Origin](https://developercertificate.org/). Git adds the line:

```bash
git commit -s
```

If you use an AI tool, you answer for its output as for your own code: read it, understand it and test it.
