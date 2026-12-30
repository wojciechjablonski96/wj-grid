# Changelog

## [1.0.0](https://github.com/wojciechjablonski96/wj-grid/compare/v0.3.0...v1.0.0) (2026-12-30)


### Features

* a dragged column follows the pointer, and the others make room ([#867](https://github.com/wojciechjablonski96/wj-grid/issues/867)) ([a3dc99d](https://github.com/wojciechjablonski96/wj-grid/commit/a3dc99dfd70409756692cc8bb4afd29109aefa17))
* columns are dragged in the column chooser and the side panel ([#869](https://github.com/wojciechjablonski96/wj-grid/issues/869)) ([04d3146](https://github.com/wojciechjablonski96/wj-grid/commit/04d314692fcb7f895fd03228b325526d9c042c98))
* small buttons show a background under the mouse and when pressed ([#862](https://github.com/wojciechjablonski96/wj-grid/issues/862)) ([6bf2328](https://github.com/wojciechjablonski96/wj-grid/commit/6bf232849a57344e0938c2ad25f5a5da7ea19876)), refs [#855](https://github.com/wojciechjablonski96/wj-grid/issues/855)
* the API is stable ([96d9dd0](https://github.com/wojciechjablonski96/wj-grid/commit/96d9dd00992bff580e258af531a8c5abdf8ee256))
* the fields, checkboxes and dialogs have one look ([#874](https://github.com/wojciechjablonski96/wj-grid/issues/874)) ([21e42c1](https://github.com/wojciechjablonski96/wj-grid/commit/21e42c18f5ce7db0f2b56f7bb8499ac6027d45a8))
* the grid has a finished look with no theme ([#865](https://github.com/wojciechjablonski96/wj-grid/issues/865)) ([56cdd87](https://github.com/wojciechjablonski96/wj-grid/commit/56cdd878bd939e442a146c09d563d954134bfb94)), refs [#854](https://github.com/wojciechjablonski96/wj-grid/issues/854)
* the grid has one set of icons, in the menus too ([#871](https://github.com/wojciechjablonski96/wj-grid/issues/871)) ([29c94f4](https://github.com/wojciechjablonski96/wj-grid/commit/29c94f4d20e2b9c5405790e62895686a3490f787)), refs [#856](https://github.com/wojciechjablonski96/wj-grid/issues/856)


### Bug Fixes

* Firefox shows the placeholders of the filters right to left ([#879](https://github.com/wojciechjablonski96/wj-grid/issues/879)) ([7fd271c](https://github.com/wojciechjablonski96/wj-grid/commit/7fd271c467cef78bce4692e5cd17c4350f8c5a36))

## [0.3.0](https://github.com/wojciechjablonski96/wj-grid/compare/v0.2.0...v0.3.0) (2026-12-29)


### Features

* a cell is edited by searching a list of options ([#829](https://github.com/wojciechjablonski96/wj-grid/issues/829)) ([cbd1fc9](https://github.com/wojciechjablonski96/wj-grid/commit/cbd1fc90152dbdea82986258efc2f89ed8ec5701))
* groups of a server have pages, reload, selection and export ([#819](https://github.com/wojciechjablonski96/wj-grid/issues/819)) ([07f5225](https://github.com/wojciechjablonski96/wj-grid/commit/07f522574bde95fbe94b23c112e6cfd14e3dbec7))
* rows are filtered across columns, with and, or and groups ([#823](https://github.com/wojciechjablonski96/wj-grid/issues/823)) ([c0c90d0](https://github.com/wojciechjablonski96/wj-grid/commit/c0c90d0e636cfaff4f4de4973d3512b69fb114f8))
* rows are grouped by the server ([#817](https://github.com/wojciechjablonski96/wj-grid/issues/817)) ([48d9e60](https://github.com/wojciechjablonski96/wj-grid/commit/48d9e60d57d71aeca3d440d171489ba0565b8528))
* the grid works with Angular 21 too ([#844](https://github.com/wojciechjablonski96/wj-grid/issues/844)) ([1a064c8](https://github.com/wojciechjablonski96/wj-grid/commit/1a064c816a247f197f2d08684e44db6b8ec50c3f))
* the options of a cell are loaded while the user types ([#830](https://github.com/wojciechjablonski96/wj-grid/issues/830)) ([a4bf1f1](https://github.com/wojciechjablonski96/wj-grid/commit/a4bf1f1169771f58a41b9816d836cfa8168edb52))
* the user filters by several columns in a dialog next to the grid ([#824](https://github.com/wojciechjablonski96/wj-grid/issues/824)) ([8a1b172](https://github.com/wojciechjablonski96/wj-grid/commit/8a1b17260e106aa997da9e00d2817a81dab9e31d))


### Bug Fixes

* a copy right after an arrow is not lost ([#839](https://github.com/wojciechjablonski96/wj-grid/issues/839)) ([a13e804](https://github.com/wojciechjablonski96/wj-grid/commit/a13e804333be8dcc8cc1bde52fee3711d382c37f))
* a cut text is known to be cut in Firefox and WebKit ([#835](https://github.com/wojciechjablonski96/wj-grid/issues/835)) ([b64388a](https://github.com/wojciechjablonski96/wj-grid/commit/b64388a69e23c656e566182f60e2223c0de26e6f))
* a menu opened with a key starts at its first item in WebKit ([#838](https://github.com/wojciechjablonski96/wj-grid/issues/838)) ([4b070eb](https://github.com/wojciechjablonski96/wj-grid/commit/4b070eb0deec83a159d182aadc1a2c5253635555))
* rows changed and sorted elsewhere together do not take the view along ([#821](https://github.com/wojciechjablonski96/wj-grid/issues/821)) ([1e98c4e](https://github.com/wojciechjablonski96/wj-grid/commit/1e98c4ecda040f2d32553c848f0c22f1f5629460))
* rows stay where they are after a measure in WebKit ([#836](https://github.com/wojciechjablonski96/wj-grid/issues/836)) ([c90d585](https://github.com/wojciechjablonski96/wj-grid/commit/c90d58550b7439f4e36cb2da63133cec5a76625f))
* the focus of the grid in Firefox and WebKit ([#834](https://github.com/wojciechjablonski96/wj-grid/issues/834)) ([d44dccc](https://github.com/wojciechjablonski96/wj-grid/commit/d44dccca59c16922ad2e172bafb8c367dea2a152))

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
