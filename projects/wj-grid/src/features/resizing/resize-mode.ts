import { afterNextRender, signal } from '@angular/core';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import { isCtrlOrMeta } from '../../core/logic/key-modifiers';
import { ResizeEffect, applyResizeKey } from '../../core/logic/resize-width';
import { columnDraft, isColumnDraft } from '../../core/logic/width-draft';
import type { ResizingPort } from '../../core/contracts/resizing-port';
import type { AnnounceTiming, ResizeWidths } from './resize-widths';

/** What `ColumnResizing` does after a key, a confirm or a press in resize mode. */
export type ModeOutcome<T> =
  | { readonly kind: 'none' }
  | { readonly kind: 'finish' }
  | {
      readonly kind: 'commit';
      readonly columnId: string;
      readonly original: number;
      readonly width: number;
    }
  | { readonly kind: 'reset'; readonly column: WjGridResolvedColumn<T> };

const NONE = { kind: 'none' } as const;
const FINISH = { kind: 'finish' } as const;

/**
 * Keyboard resize mode: entered with Ctrl+Enter (Cmd+Enter), a click on a handle or the header
 * menu; arrows step the width shown, Enter keeps it, Escape puts the width back.
 */
export class ResizeMode<T> {
  /** The column in resize mode and its width before the mode, to cancel. */
  private readonly mode = signal<{ readonly columnId: string; readonly original: number } | null>(
    null,
  );

  constructor(
    private readonly port: ResizingPort<T>,
    private readonly widths: ResizeWidths<T>,
  ) {}

  isOn(): boolean {
    return this.mode() !== null;
  }

  columnId(): string | null {
    return this.mode()?.columnId ?? null;
  }

  /** The width the mode began with when it is on this column, else null. */
  originalFor(columnId: string): number | null {
    const mode = this.mode();
    return mode?.columnId === columnId ? mode.original : null;
  }

  /** Whether the mode is on and focus is now somewhere other than its header. */
  isFocusOutside(focused: Element | null): boolean {
    const mode = this.mode();
    return mode !== null && focused !== this.port.headerCellOf(mode.columnId);
  }

  /** Enters resize mode on a column, showing `width` as its draft. */
  enter(column: WjGridResolvedColumn<T>, width: number, announce: AnnounceTiming): void {
    this.port.cellTooltip.hideTooltip();
    // An open menu closes without moving focus.
    this.port.menuStatus.close();
    this.mode.set({ columnId: column.id, original: width });
    this.port.columnModel.setDraft(columnDraft(column.id, width, true));
    this.widths.say(
      () =>
        this.port.intl.texts().resizeStarted(column.header) +
        ' ' +
        this.port.intl.texts().columnWidth(column.header, this.widths.share(width)),
      announce,
    );
  }

  /** Without a gesture, Ctrl+Enter (Cmd+Enter) on a resizable header enters resize mode. */
  onShortcut(event: KeyboardEvent): KeyOutcome {
    const header = this.activeHeader();
    if (!header?.source.resizable || !isResizeModeShortcut(event)) {
      return 'pass';
    }
    event.preventDefault();
    this.enter(header, this.widths.currentWidth(header), 'now');
    return 'stop';
  }

  /** A key in resize mode, through the key table. The mode must be on. */
  onKey(event: KeyboardEvent): ModeOutcome<T> {
    const mode = this.mode()!;
    const draft = this.port.columnModel.draft();
    const column = this.widths.columnOf(mode.columnId);
    if (!column || !isColumnDraft(draft, mode.columnId)) {
      // Stale: a column model update took the draft away.
      return FINISH;
    }
    const result = applyResizeKey({ ...mode, draft: draft.widths[mode.columnId] }, event, {
      rtl: this.port.isRtl(),
      bounds: column.bounds,
    });
    if (result.preventDefault) {
      event.preventDefault();
    }
    const effect = result.effect;
    switch (effect.kind) {
      case 'step':
      case 'limit':
        this.applyStep(column, result.state!.draft, effect);
        return NONE;
      case 'fit':
        this.applyFit(column);
        return NONE;
      case 'reset':
        return { kind: 'reset', column };
      case 'confirm':
        return this.confirm();
      case 'cancel':
        this.cancel(column, mode.original);
        return FINISH;
      case 'ignore':
      case 'pass':
        return NONE;
    }
  }

  /** Ends resize mode: the draft's width is written if it is on the mode's column. */
  confirm(): ModeOutcome<T> {
    const mode = this.mode();
    const draft = this.port.columnModel.draft();
    if (!mode) {
      return NONE;
    }
    if (isColumnDraft(draft, mode.columnId)) {
      return {
        kind: 'commit',
        columnId: mode.columnId,
        original: mode.original,
        width: draft.widths[mode.columnId],
      };
    }
    return FINISH;
  }

  /**
   * A primary press in the header row, in resize mode: the draft puts the column's trailing edge
   * under the pointer. Returns whether it did.
   */
  placeEdge(event: PointerEvent): boolean {
    const mode = this.mode();
    const cell = this.port.ownCell(event.target);
    if (!mode || cell?.dataset['row'] !== '0' || event.button !== 0 || !event.isPrimary) {
      return false;
    }
    const width = this.widths.widthAt(mode.columnId, event.clientX);
    if (width === null) {
      return false;
    }
    this.port.columnModel.setDraft(columnDraft(mode.columnId, width, true));
    return true;
  }

  leave(): void {
    this.mode.set(null);
  }

  /** The column of the active cell when it is a header cell. */
  private activeHeader(): WjGridResolvedColumn<T> | undefined {
    const active = this.port.focus.active();
    return active?.kind === 'cell' && active.row === 0
      ? this.port.columnModel.resolved()[active.column]
      : undefined;
  }

  /** Shows the stepped width; a step is announced after the keys stop, a limit at once. */
  private applyStep(
    column: WjGridResolvedColumn<T>,
    width: number,
    effect: Extract<ResizeEffect, { kind: 'step' | 'limit' }>,
  ): void {
    const texts = this.port.intl.texts();
    const header = column.header;
    this.port.columnModel.setDraft(columnDraft(column.id, width, true));
    if (effect.kind === 'step') {
      this.port.announcer.announceLater(() => texts.columnWidth(header, this.widths.share(width)));
    } else {
      this.port.announcer.announce(
        effect.bound === 'min' ? texts.widthMinimum(header) : texts.widthMaximum(header),
      );
    }
    this.revealEdge(column.id);
  }

  /** A draft, as a step: Escape still restores the width the mode began with. */
  private applyFit(column: WjGridResolvedColumn<T>): void {
    const width = this.widths.fitWidth(column);
    if (width === null) {
      return;
    }
    this.port.columnModel.setDraft(columnDraft(column.id, width, true));
    this.port.announcer.cancel();
    this.port.announcer.announce(
      this.port.intl.texts().widthFitted(column.header, this.widths.share(width)),
    );
    this.revealEdge(column.id);
  }

  /** Escape in resize mode announces the width it puts back; the caller finishes. */
  private cancel(column: WjGridResolvedColumn<T>, original: number): void {
    this.port.announcer.announce(
      this.port.intl.texts().widthCancelled(column.header, this.widths.share(original)),
    );
  }

  /** Scrolls the grid sideways so the edge of the column in resize mode stays in view. */
  private revealEdge(columnId: string): void {
    afterNextRender(
      {
        write: () => {
          const header = this.port.headerCellOf(columnId);
          if (!header) {
            return;
          }
          const box = this.port.host.getBoundingClientRect();
          const rect = header.getBoundingClientRect();
          const start = box.left + this.port.host.clientLeft;
          if (this.port.isRtl()) {
            const overflow = start - rect.left;
            if (overflow > 0) {
              this.port.host.scrollLeft -= overflow;
            }
          } else {
            const overflow = rect.right - (start + this.port.host.clientWidth);
            if (overflow > 0) {
              this.port.host.scrollLeft += overflow;
            }
          }
        },
      },
      { injector: this.port.injector },
    );
  }
}

/** Ctrl+Enter (Cmd+Enter on macOS), not held, with no other modifier. */
function isResizeModeShortcut(event: KeyboardEvent): boolean {
  return (
    event.key === 'Enter' &&
    isCtrlOrMeta(event) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat
  );
}
