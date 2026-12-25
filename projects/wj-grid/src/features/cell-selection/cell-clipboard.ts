import type { CellClipboardPort } from '../../core/contracts/cell-clipboard-port';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import { type CopiedCells, pasteBlock } from '../../core/logic/cell-paste';
import type { CellRect } from '../../core/logic/cell-range';
import { readTable, writeHtml, writeText } from '../../core/logic/clipboard-table';
import { isPaste } from '../../core/logic/key-modifiers';
import { isSameText } from '../../core/logic/parse-text';

/**
 * Copying the marked cells and pasting on them (#277), with the events of the browser: they need no permission, and
 * come from its menu as well as from the keyboard.
 * A paste tells the app what to write.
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
    const columns = this.port.columnModel
      .resolved()
      .slice(source.firstColumn, source.lastColumn + 1)
      .filter((column) => !column.source.rowSelector);
    const rows = this.port.items().slice(source.firstRow, source.lastRow + 1);
    const table = rows.map((row) => columns.map((column) => column.text(row)));
    const text = writeText(table);
    const isText = columns.map((column) => (column.source.type ?? 'text') === 'text');
    event.clipboardData.setData('text/plain', text);
    event.clipboardData.setData('text/html', writeHtml(table, isText));
    this.copied = {
      text,
      columnIds: columns.map((column) => column.id),
      values: rows.map((row) => columns.map((column) => column.value(row))),
    };
    this.port.announcer.announce(this.port.intl.texts().cellsCopied(table.length, columns.length));
  }

  private onPaste(event: ClipboardEvent): void {
    const marked = this.cellsFor(event);
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (!marked || text === '') {
      return;
    }
    event.preventDefault();
    const { changes, pasted, refused, target } = pasteBlock({
      block: readTable(text),
      copied: this.copied && isSameText(this.copied.text, text) ? this.copied : null,
      marked,
      rows: this.port.items(),
      columns: this.port.columnModel.resolved(),
      locale: this.port.intl.locale(),
      texts: this.port.intl.texts(),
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

  /** The marked cells, when the event is meant for them; `null` leaves it to others. */
  private cellsFor(event: ClipboardEvent): CellRect | null {
    const cell = this.port.focus.focusTarget();
    const isFocused = cell !== null && cell === cell.ownerDocument.activeElement;
    return isFocused && !event.defaultPrevented && !this.port.gestures.busy()
      ? this.port.selection.source()
      : null;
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
