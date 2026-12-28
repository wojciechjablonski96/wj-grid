import type { CellMenuCommands, CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridIntl } from '../../core/angular/wj-grid-intl';
import type { CellPlace } from '../../core/logic/cell-range';
import type { CellClipboard } from './cell-clipboard';
import type { CellFill } from './cell-fill';
import type { CellSelection } from './cell-selection';

type CommandId = 'copy' | 'paste' | 'fill-down' | 'mark';

/** What the marked cells offer in the menu of a cell (#278, D6), for those without a keyboard. */
export class CellCommands<T> implements CellMenuCommands {
  constructor(
    private readonly intl: Pick<WjGridIntl, 'texts'>,
    private readonly selection: Pick<CellSelection<T>, 'canMark' | 'pressStart' | 'markFromPress'>,
    private readonly fill: Pick<CellFill<T>, 'canFillDown' | 'fillDown'>,
    private readonly clipboard: Pick<CellClipboard<T>, 'canCopy' | 'canPaste' | 'copy' | 'paste'>,
  ) {}

  menuItems({ cell, source, isByPress }: CellMenuSubject): readonly MenuItem[] {
    if (!this.selection.canMark(cell)) {
      return [];
    }
    const texts = this.intl.texts();
    const items: readonly [CommandId, string, boolean][] = [
      ['copy', texts.copyCells, this.clipboard.canCopy()],
      ['paste', texts.pasteCells, this.clipboard.canPaste(source)],
      ['fill-down', texts.fillDown, this.fill.canFillDown(source)],
      ['mark', texts.markUpToHere, isByPress && this.selection.pressStart(cell) !== null],
    ];
    return items
      .filter(([, , isOffered]) => isOffered)
      .map(([id, label]) => ({ id, label, kind: 'command', group: 'cells' }));
  }

  runMenuItem(id: string, cell: CellPlace): void {
    switch (id as CommandId) {
      case 'copy':
        void this.clipboard.copy();
        break;
      case 'paste':
        void this.clipboard.paste();
        break;
      case 'fill-down':
        this.fill.fillDown();
        break;
      case 'mark':
        this.selection.markFromPress(cell);
        break;
    }
  }
}
