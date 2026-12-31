import { isDevMode } from '@angular/core';

/** What an app can get wrong about the pivot of its server (#889, D3, D8). */
export type PivotWarning = 'noCells' | 'noOuterCell' | 'otherPath' | 'update';

const TEXTS: Readonly<Record<PivotWarning, (path: string) => string>> = {
  noCells: () =>
    '`loadPivot` answered with groups that have no `cells`, though there are columns: ' +
    'all their cells are blank.',
  noOuterCell: (path) =>
    `\`loadPivot\` answered for all the rows without a cell for the path \`${path}\`, ` +
    'and with cells inside it: the total of that column is blank.',
  otherPath: (path) =>
    `\`loadPivot\` answered with a cell for the path \`${path}\`, which all the rows did not ` +
    'have: it is not shown. If rows were added, call `reload()`.',
  update: () => '`update` changes nothing while the server makes a pivot: call `reload()`.',
};

/** Says each thing once, while the app is developed. */
export class PivotWarnings {
  private readonly said = new Set<PivotWarning>();

  /** @param path the keys of the path it is about, as JSON. */
  warn(about: PivotWarning, path = ''): void {
    if (isDevMode() && !this.said.has(about)) {
      this.said.add(about);
      console.warn(`wj-grid: ${TEXTS[about](path)}`);
    }
  }
}
