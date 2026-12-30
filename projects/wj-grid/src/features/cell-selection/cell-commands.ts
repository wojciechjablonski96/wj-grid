import type { CellMenuCommands, CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridIntl } from '../../core/angular/wj-grid-intl';
import type { CellPlace } from '../../core/logic/cell-range';
import type { IconName } from '../../core/logic/icon-paths';
import type { CellClipboard } from './cell-clipboard';
import type { CellFill } from './cell-fill';
import type { CellSelection } from './cell-selection';
import type { RowMarks } from './row-marks';

type CommandId = 'copy' | 'paste' | 'fill-down' | 'mark' | 'mark-rows';

/** What the marked cells offer in the menu of a cell (#278, D6), for those without a keyboard. */
export class CellCommands<T> implements CellMenuCommands {
  constructor(
    private readonly intl: Pick<WjGridIntl, 'texts'>,
    private readonly selection: Pick<CellSelection<T>, 'canMark' | 'pressStart' | 'markFromPress'>,
    private readonly rowMarks: Pick<RowMarks<T>, 'canMarkFromPress' | 'markFromPress'>,
    private readonly fill: Pick<CellFill<T>, 'canFillDown' | 'fillDown'>,
    private readonly clipboard: Pick<CellClipboard<T>, 'canCopy' | 'canPaste' | 'copy' | 'paste'>,
  ) {}

  menuItems({ cell, source, isWholeRow, isByPress }: CellMenuSubject): readonly MenuItem[] {
    if (!this.selection.canMark(cell)) {
      return [];
    }
    const texts = this.intl.texts();
    const canMarkCells = !isWholeRow && this.selection.pressStart(cell) !== null;
    const canMarkRows = isWholeRow && this.rowMarks.canMarkFromPress(cell.row);
    const items: readonly [CommandId, string, IconName, boolean][] = [
      ['copy', texts.copyCells, 'copy', this.clipboard.canCopy()],
      ['paste', texts.pasteCells, 'paste', this.clipboard.canPaste(source)],
      ['fill-down', texts.fillDown, 'fill-down', this.fill.canFillDown(source)],
      ['mark', texts.markUpToHere, 'select', isByPress && canMarkCells],
      ['mark-rows', texts.markUpToHere, 'select', isByPress && canMarkRows],
    ];
    return items
      .filter(([, , , isOffered]) => isOffered)
      .map(([id, label, icon]) => ({ id, label, icon, kind: 'command', group: 'cells' }));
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
      case 'mark-rows':
        this.rowMarks.markFromPress(cell.row);
        break;
    }
  }
}
