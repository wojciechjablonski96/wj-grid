# Changelog

## [0.2.0](https://github.com/wojciechjablonski96/wj-grid/compare/v0.1.0...v0.2.0) (2026-12-28)


### ⚠ BREAKING CHANGES

* the package has a new name: `@wojciechjablonski/grid` → `@wojciechjablonski/grid-angular`. Change it in the dependencies, in the imports, and in the path of the theme: `@wojciechjablonski/grid/theme/material` → `@wojciechjablonski/grid-angular/theme/material`. The old package gets no new versions.

### Features

* the package is named @wojciechjablonski/grid-angular ([#809](https://github.com/wojciechjablonski96/wj-grid/issues/809)) ([de8f8b8](https://github.com/wojciechjablonski96/wj-grid/commit/de8f8b8b8c8b28aaed9af29dc9690ad83d6f268d))

## [0.1.0](https://github.com/wojciechjablonski96/wj-grid/compare/v0.0.3...v0.1.0) (2026-12-28)


### ⚠ BREAKING CHANGES

* names of the public API change: `withRowChanges` → `wjGridChangeRows`, `WjGridOption` → `WjGridEditorOption`, `WjGridRowsRequest.page` → `pageIndex`, `WjGridRowsRequest.size` → `pageSize`, `WjGridRemoteRows.failure` → `error`, `rowGroupsOpen` → `rowGroupsOpenByDefault`, `rowsOpen` → `rowsOpenByDefault`, `WjGridColumnGroup.initiallyOpen` → `openByDefault`, `filterRow` → `showFilterRow`, `cellChanged` → `isCellChanged`, `fullWidthRow` → `isFullWidthRow`, `WjGridLazyChildren.toLoad` → `hasMore`, `WjGridTableOptions.columns` → `columnIds`, `WjGridColumnGroupLabelContext.open` → `isOpen`, `WjGridPrintOptions.isLandscape` → `landscape`, `mode="load-more"` → `mode="loadMore"`, `editor: 'large-text'` → `editor: 'largeText'`. The compiler does not find three uses: a `load` that sends the whole request to a server now sends `pageIndex` and `pageSize`; in a label of a group of columns `let-open="open"` becomes `let-open="isOpen"`; `rowsOpen`, `rowGroupsOpen` and `filterRow` written as attributes without brackets do nothing any more. A `WjGridClass` is a readonly list: code that adds to one, or passes it on as a `string[]`, copies it first. `--wj-grid-row-height`, never for apps, is now `--wj-grid-row-height-internal`.
* the `protected` members of the components, and `template` of the template directives, are no longer in the published types. They were for the templates of the grid. Use the inputs, the outputs and `WjGridApi`.

### Features

* names that follow one rule ([#799](https://github.com/wojciechjablonski96/wj-grid/issues/799)) ([1da9812](https://github.com/wojciechjablonski96/wj-grid/commit/1da98123ef5d76a6babb05beb22f864923dd7427))
* the published types have only what is public ([#798](https://github.com/wojciechjablonski96/wj-grid/issues/798)) ([32b758f](https://github.com/wojciechjablonski96/wj-grid/commit/32b758f2d5766c489bfdf61360cb27b0d4a724d7))

## [0.0.3](https://github.com/wojciechjablonski96/wj-grid/compare/v0.0.2...v0.0.3) (2026-12-28)


### Bug Fixes

* a drag ends when what it pressed goes ([#772](https://github.com/wojciechjablonski96/wj-grid/issues/772)) ([a712a5a](https://github.com/wojciechjablonski96/wj-grid/commit/a712a5a8b0902a5a0f558faf8ce8958991b8f142))
* a menu keeps the focus when its focused item goes ([#767](https://github.com/wojciechjablonski96/wj-grid/issues/767)) ([6f014b9](https://github.com/wojciechjablonski96/wj-grid/commit/6f014b991ac04a8e54a6ababfb5ae10425ab7ec7))
* a paste on a list of options takes only its values ([#781](https://github.com/wojciechjablonski96/wj-grid/issues/781)) ([3b2c934](https://github.com/wojciechjablonski96/wj-grid/commit/3b2c934215294dc6e93a42ebe526635c5f5127a6)), refs [#779](https://github.com/wojciechjablonski96/wj-grid/issues/779)
* a pinned column covers an open editor ([#766](https://github.com/wojciechjablonski96/wj-grid/issues/766)) ([f816865](https://github.com/wojciechjablonski96/wj-grid/commit/f816865e36abcd0232e3bd7c28a8f7ab4f521d5f))
* a resized edge stays under the pointer when the grid scrolls ([#774](https://github.com/wojciechjablonski96/wj-grid/issues/774)) ([ffc42fd](https://github.com/wojciechjablonski96/wj-grid/commit/ffc42fd7c73003102a5b79aa5e6c8d412465cb0b))
* a second failure of the rows is announced too ([#768](https://github.com/wojciechjablonski96/wj-grid/issues/768)) ([df57623](https://github.com/wojciechjablonski96/wj-grid/commit/df576231aeb14c0d5858c6c30d82e4034156d390))
* another remote source starts a list again, and says nothing of the old one ([#777](https://github.com/wojciechjablonski96/wj-grid/issues/777)) ([7af2b02](https://github.com/wojciechjablonski96/wj-grid/commit/7af2b02decb6003abeb152e9749a1da013be271c))
* another source of a remote list starts at its first page ([#769](https://github.com/wojciechjablonski96/wj-grid/issues/769)) ([cc0d825](https://github.com/wojciechjablonski96/wj-grid/commit/cc0d82585209c08a63a36e027621013e0a5aa563))
* rows can be dropped on a grid in another shadow root ([#773](https://github.com/wojciechjablonski96/wj-grid/issues/773)) ([630b46d](https://github.com/wojciechjablonski96/wj-grid/commit/630b46d2232410b58f8b2ad7cf61c17f77b40e23))
* the buttons of dialogs can be read in forced colours ([#765](https://github.com/wojciechjablonski96/wj-grid/issues/765)) ([26b6e1e](https://github.com/wojciechjablonski96/wj-grid/commit/26b6e1e0e05ec2defa19415aff7ead4e7b0f6ecf))
* unchecked filter values stay unchecked when they come back ([#771](https://github.com/wojciechjablonski96/wj-grid/issues/771)) ([1311f6d](https://github.com/wojciechjablonski96/wj-grid/commit/1311f6d88ef1cb57972c20ad4a8c5c27f08b892c))

## [0.0.2](https://github.com/wojciechjablonski96/wj-grid/compare/v0.0.1...v0.0.2) (2026-12-28)


### Bug Fixes

* a date that does not exist stays when its editor closes ([#754](https://github.com/wojciechjablonski96/wj-grid/issues/754)) ([d9cfd9f](https://github.com/wojciechjablonski96/wj-grid/commit/d9cfd9fc3744190e6f8cb69efa8a9c0ecedea3f7))
