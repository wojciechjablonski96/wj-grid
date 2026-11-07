# wj-grid

A data grid for Angular, published as `@wojciechjablonski/grid`. Work in progress (`0.x`):
the roadmap is in [`docs/analysis/10-wj-grid.md`](../../../docs/analysis/10-wj-grid.md).

Peer dependencies are `@angular/core` and `@angular/common` only; no runtime dependency.

```ts
import { WjGrid } from '@wojciechjablonski/grid';
```

## Develop

From `client/`:

```bash
npm run build:grid   # package with ng-packagr, output in dist/wj-grid
ng test wj-grid      # specs
ng lint wj-grid
```

## Contributing

Licensed under the [MIT licence](LICENSE). Contributions are accepted under the
[Developer Certificate of Origin](https://developercertificate.org): sign every commit off with
`git commit -s`, which adds a `Signed-off-by:` line. There is no CLA. Code and text copied from
another grid are not accepted.
