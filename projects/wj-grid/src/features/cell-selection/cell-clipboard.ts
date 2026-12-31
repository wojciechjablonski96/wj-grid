import { isControlColumn } from '../../core/logic/control-columns';
import type { CellClipboardPort } from '../../core/contracts/cell-clipboard-port';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import { hasFormulaAt } from '../../core/logic/cell-change';
import { mayBeEditable } from '../../core/logic/cell-fill';
import { type CopiedCells, type ExactValue, pasteBlock } from '../../core/logic/cell-paste';
import { type CellRect, isSameRect } from '../../core/logic/cell-range';
import { type HtmlCell, readTable, writeHtml, writeText } from '../../core/logic/clipboard-table';
import { isPaste } from '../../core/logic/key-modifiers';
import { type DataItem, isAppRow, isGap } from '../../core/logic/group-rows';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { isSameText } from '../../core/logic/parse-text';
import { focusedFrom } from '../../core/logic/shadow-root';

/** What a copy puts on the clipboard, and what the grid remembers of it. */
interface Copy extends CopiedCells {
  readonly html: string;
}

interface CopiedCell {
  readonly text: string;
  readonly exact: ExactValue | null;
}

/** What must stay as it is while the browser reads the clipboard; new row objects may come. */
interface PlaceToPaste {
  readonly source: CellRect | null;
  readonly keys: readonly unknown[];
  readonly columnIds: readonly string[];
}

/**
 * Copying the marked cells and pasting on them (#277), with the events of the browser: they need no
 * permission, and come from its menu as well as from the keyboard. The grid's own menu has no such
 * event, and asks for the clipboard (#278). A paste tells the app what to write.
 */
export class CellClipboard<T> implements KeyHandler {
  /** The last copy, whose values come back exact (D5). */
  private copied: CopiedCells | null = null;

  constructor(private readonly port: CellClipboardPort<T>) {}

  /** On the document: a browser may send the event to the page instead of the focused cell (D2). */
  listen(): () => void {
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const page = this.port.host.ownerDocument;
    page.addEventListener('copy', (event) => this.onCopy(event), options);
    page.addEventListener('paste', (event) => this.onPaste(event), options);
    return () => listeners.abort();
  }

  /** A held Ctrl+V pastes once: after the first the marked cells may be others (D2). */
  onKey(event: KeyboardEvent): KeyOutcome {
    if (!this.port.isOn() || !event.repeat || !isPaste(event)) {
      return 'pass';
    }
    event.preventDefault();
    return 'stop';
  }

  private onCopy(event: ClipboardEvent): void {
    const source = this.cellsFor(event);
    if (!source || !event.clipboardData || this.isTextMarked()) {
      return;
    }
    event.preventDefault();
    const copy = this.copyOf(source);
    event.clipboardData.setData('text/plain', copy.text);
    event.clipboardData.setData('text/html', copy.html);
    this.onCopied(copy);
  }

  /** Whether the browser lets a menu write cells; not on a page without HTTPS. */
  canCopy(): boolean {
    return typeof ClipboardItem !== 'undefined' && this.systemClipboard()?.write !== undefined;
  }

  /** Whether a menu can read the clipboard, and something could be written from `source` on. */
  canPaste(source: CellRect): boolean {
    const columns = this.port.columnModel.resolved().slice(source.firstColumn);
    return (
      this.systemClipboard()?.readText !== undefined &&
      columns.some((column) => mayBeEditable(column.source))
    );
  }

  /** Copies from a menu, where there is no event of the browser (#278). */
  async copy(): Promise<void> {
    const source = this.port.selection.source();
    if (!source) {
      return;
    }
    const copy = this.copyOf(source);
    try {
      const item = new ClipboardItem({
        'text/plain': new Blob([copy.text], { type: 'text/plain' }),
        'text/html': new Blob([copy.html], { type: 'text/html' }),
      });
      await this.systemClipboard()!.write([item]);
      this.onCopied(copy);
    } catch {
      this.port.announcer.announce(this.port.intl.texts().notCopied);
    }
  }

  /** Pastes from a menu. The browser may ask the user first, so the grid may have changed. */
  async paste(): Promise<void> {
    const before = this.placeToPaste();
    const text = await this.readClipboard();
    if (this.port.isDestroyed()) {
      return;
    }
    const marked = this.port.selection.source();
    if (text === '' || !marked || !isSamePlaceToPaste(before, this.placeToPaste())) {
      this.port.announcer.announce(this.port.intl.texts().nothingPasted);
    } else {
      this.pasteText(marked, text);
    }
  }

  private onCopied({ text, columnIds, values }: Copy): void {
    this.copied = { text, columnIds, values };
    this.port.announcer.announce(
      this.port.intl.texts().cellsCopied(values.length, columnIds.length),
    );
  }

  private copyOf(source: CellRect): Copy {
    const columns = this.port.columnModel
      .resolved()
      .slice(source.firstColumn, source.lastColumn + 1)
      .filter((column) => !isControlColumn(column.source));
    const rows = this.port.items().slice(source.firstRow, source.lastRow + 1);
    const cells = rows.map((row) => this.cellsOf(row, columns));
    const table = cells.map((line) => line.map(({ text }) => text));
    return {
      text: writeText(table),
      html: writeHtml(
        cells.map((line) =>
          line.map(({ text, exact }, index) => ({ text, kind: kindOf(columns[index], exact) })),
        ),
      ),
      columnIds: columns.map((column) => column.id),
      values: cells.map((line) => line.map(({ exact }) => exact)),
    };
  }

  /** What the cells of a row show, and what is behind it: nothing of one under another (#288, D8). */
  private cellsOf(
    row: DataItem<T>,
    columns: readonly WjGridResolvedColumn<T>[],
  ): readonly CopiedCell[] {
    if (isGap(row)) {
      // An empty line, so that a paste over the same rows still meets each of them.
      return columns.map(() => ({ text: '', exact: null }));
    }
    if (!isAppRow(row)) {
      return columns.map((column) => ({ text: this.port.groupText(row, column), exact: null }));
    }
    const covered = this.port.coveredIn(row);
    return columns.map((column) =>
      covered.has(column.id)
        ? { text: '', exact: null }
        : { text: column.text(row), exact: this.exactOf(row, column) },
    );
  }

  private exactOf(row: T, column: WjGridResolvedColumn<T>): ExactValue {
    const value = column.value(row);
    return hasFormulaAt(column, row)
      ? { value, formula: this.port.formulas.lift({ row, columnId: column.id }) }
      : { value };
  }

  private onPaste(event: ClipboardEvent): void {
    const marked = this.cellsFor(event);
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (!marked || text === '') {
      return;
    }
    event.preventDefault();
    this.pasteText(marked, text);
  }

  private pasteText(marked: CellRect, text: string): void {
    const { changes, pasted, refused, target } = pasteBlock({
      block: readTable(text),
      copied: this.copied && isSameText(this.copied.text, text) ? this.copied : null,
      marked,
      rows: this.port.items(),
      mayWrite: (row, columnId) => this.port.mayWrite(row, columnId),
      columns: this.port.columnModel.resolved(),
      locale: this.port.intl.locale(),
      texts: this.port.intl.texts(),
      formulas: this.port.formulas,
    });
    if (pasted > 0) {
      this.port.selection.select(
        { row: target.firstRow, column: target.firstColumn },
        { row: target.lastRow, column: target.lastColumn },
      );
    }
    if (changes.length > 0) {
      this.port.emit({ source: 'paste', changes });
    }
    this.port.announcer.announce(this.port.intl.texts().cellsPasted(pasted, refused));
  }

  /** The text of the clipboard; `''` when the browser or the user refuses it. */
  private async readClipboard(): Promise<string> {
    try {
      return (await this.systemClipboard()?.readText()) ?? '';
    } catch {
      return '';
    }
  }

  private systemClipboard(): Clipboard | undefined {
    return this.port.host.ownerDocument.defaultView?.navigator.clipboard;
  }

  private placeToPaste(): PlaceToPaste {
    return {
      source: this.port.gestures.busy() ? null : this.port.selection.source(),
      keys: this.port.keys(),
      columnIds: this.port.columnModel.resolved().map((column) => column.id),
    };
  }

  /** The marked cells, when the event is meant for them; `null` leaves it to others. */
  private cellsFor(event: ClipboardEvent): CellRect | null {
    return this.isOnCell() && !event.defaultPrevented && !this.port.gestures.busy()
      ? this.port.selection.source()
      : null;
  }

  /**
   * The focus is on a cell, not on a widget in one. It need not be the active one: right after a
   * key the focus is still on the cell before it, until the grid renders (#789).
   */
  private isOnCell(): boolean {
    const focused = focusedFrom(this.port.host);
    return focused !== null && focused === this.port.ownFocusTarget(focused);
  }

  /** The user marked text inside the active cell, and no range: that text is what they copy. */
  private isTextMarked(): boolean {
    const cell = this.port.focus.focusTarget();
    const marked = cell?.ownerDocument.getSelection();
    return (
      !this.port.selection.hasRange() &&
      marked !== null &&
      marked !== undefined &&
      !marked.isCollapsed &&
      cell!.contains(marked.anchorNode)
    );
  }
}

function isSamePlaceToPaste(before: PlaceToPaste, after: PlaceToPaste): boolean {
  return (
    before.source !== null &&
    after.source !== null &&
    isSameRect(before.source, after.source) &&
    isSameList(before.keys, after.keys) &&
    isSameList(before.columnIds, after.columnIds)
  );
}

function isSameList(before: readonly unknown[], after: readonly unknown[]): boolean {
  return before.length === after.length && before.every((item, index) => item === after[index]);
}

/** What a copied cell is for a spreadsheet: a column of texts makes texts even of numbers. */
function kindOf<T>(column: WjGridResolvedColumn<T>, exact: CopiedCell['exact']): HtmlCell['kind'] {
  if ((column.source.type ?? 'text') === 'text') {
    return 'text';
  }
  return Number.isFinite(exact?.value) ? 'number' : 'other';
}
