import { isDevMode } from '@angular/core';

/** What an app can get wrong about the parents of its rows (#885, D4, D5). */
export type TreeWarning =
  'circle' | 'noMatches' | 'otherParent' | 'parentNotHere' | 'topRowHasParent';

const TEXTS: Readonly<Record<TreeWarning, string>> = {
  circle: '`update` left rows whose parents go round in a circle: no row was moved.',
  noMatches:
    'the rows of a tree are filtered and there is no `matches`: every row counts as a match, ' +
    'also those there only for one below.',
  otherParent:
    '`load` answered with rows of another parent: it must read only those under `parentId`.',
  parentNotHere: '`update` added a row whose parent is not here: it is not shown.',
  topRowHasParent:
    '`load` answered for `parentId: null` with a row whose parent is there too: ' +
    'it must read only the top rows.',
};

/** Says each thing once, while the app is developed. */
export class TreeWarnings {
  private readonly said = new Set<TreeWarning>();

  warn(about: TreeWarning): void {
    if (isDevMode() && !this.said.has(about)) {
      this.said.add(about);
      console.warn(`wj-grid: ${TEXTS[about]}`);
    }
  }
}
