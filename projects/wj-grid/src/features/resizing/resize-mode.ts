import { afterNextRender, signal } from '@angular/core';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import { fragmentKeyOf } from '../../core/logic/group-navigation';
import { isCtrlOrMeta } from '../../core/logic/key-modifiers';
import { ResizeEffect, applyResizeKey } from '../../core/logic/resize-width';
import type { HeaderTarget } from '../../core/logic/header-target';
import { isDraftOf } from '../../core/logic/width-draft';
import { ResizeSubject, subjectWidth } from './resize-subject';
import type { ResizingPort } from '../../core/contracts/resizing-port';
import type { AnnounceTiming, ResizeWidths } from './resize-widths';

/** What `ColumnResizing` does after a key, a confirm or a press in resize mode. */
export type ModeOutcome =
  | { readonly kind: 'none' }
  | { readonly kind: 'finish' }
  | {
      readonly kind: 'commit';
      readonly subject: ResizeSubject;
      readonly widths: Readonly<Record<string, number>>;
    }
  | { readonly kind: 'reset'; readonly subject: ResizeSubject };

const NONE = { kind: 'none' } as const;
const FINISH = { kind: 'finish' } as const;

/**
 * Keyboard resize mode, on a column or a group fragment (#448): entered with Ctrl+Enter
 * (Cmd+Enter) on its header cell, a click on its handle or the header menu; arrows step the width
 * shown, Enter keeps it, Escape puts the width back. A group's width is shared among its
 * resizable columns from their widths as the mode began.
 */
export class ResizeMode<T> {
  /** What is in resize mode, with its widths before the mode, to cancel. */
  private readonly mode = signal<ResizeSubject | null>(null);

  constructor(
    private readonly port: ResizingPort<T>,
    private readonly widths: ResizeWidths<T>,
  ) {}

  isOn(): boolean {
    return this.mode() !== null;
  }

  /** The subject in resize mode, or null. */
  subject(): ResizeSubject | null {
    return this.mode();
  }

  /** Whether the mode is on and focus is now somewhere other than its header cell. */
  isFocusOutside(focused: Element | null): boolean {
    const mode = this.mode();
    return mode !== null && focused !== this.widths.cellOf(mode.target);
  }

  /** Enters resize mode, showing the subject's widths as its draft. */
  enter(subject: ResizeSubject, announce: AnnounceTiming): void {
    this.port.cellTooltip.hideTooltip();
    // An open menu closes without moving focus.
    this.port.menuStatus.close();
    this.mode.set(subject);
    const widths = Object.fromEntries(subject.children.map((child) => [child.id, child.width]));
    this.showDraft(subject.target, widths);
    const texts = this.port.intl.texts();
    this.widths.say(
      () =>
        texts.resizeStarted(subject.header) +
        ' ' +
        texts.columnWidth(subject.header, this.widths.share(subject.original)),
      announce,
    );
  }

  /**
   * Without a gesture, Ctrl+Enter (Cmd+Enter) on a resizable header, or on a group cell with a
   * resizable column, enters resize mode.
   */
  onShortcut(event: KeyboardEvent): KeyOutcome {
    if (!isResizeModeShortcut(event)) {
      return 'pass';
    }
    const subject = this.activeSubject();
    if (!subject) {
      return 'pass';
    }
    event.preventDefault();
    this.enter(subject, 'now');
    return 'stop';
  }

  /** A key in resize mode, through the key table. The mode must be on. */
  onKey(event: KeyboardEvent): ModeOutcome {
    const mode = this.mode()!;
    const draft = this.port.columnModel.draft();
    if (!isDraftOf(draft, mode.target)) {
      // Stale: a column model update took the draft away.
      return FINISH;
    }
    const state = {
      columnId: mode.children[0].id,
      original: mode.original,
      draft: subjectWidth(mode, draft.widths),
    };
    const result = applyResizeKey(state, event, {
      growsLeft: this.widths.growsLeft(mode),
      bounds: mode.bounds,
    });
    if (result.preventDefault) {
      event.preventDefault();
    }
    const effect = result.effect;
    switch (effect.kind) {
      case 'step':
      case 'limit':
        this.applyStep(mode, result.state!.draft, effect);
        return NONE;
      case 'fit':
        this.applyFit(mode);
        return NONE;
      case 'reset':
        return { kind: 'reset', subject: mode };
      case 'confirm':
        return this.confirm();
      case 'cancel':
        this.cancel(mode);
        return FINISH;
      case 'ignore':
      case 'pass':
        return NONE;
    }
  }

  /** Ends resize mode: the draft's widths are written if the draft is the mode's. */
  confirm(): ModeOutcome {
    const mode = this.mode();
    if (!mode) {
      return NONE;
    }
    const draft = this.port.columnModel.draft();
    return isDraftOf(draft, mode.target)
      ? { kind: 'commit', subject: mode, widths: draft.widths }
      : FINISH;
  }

  /**
   * A primary press on a header cell, leaf or group, in resize mode: the draft puts the edge
   * that moves under the pointer. Returns whether it did.
   */
  placeEdge(event: PointerEvent): boolean {
    const mode = this.mode();
    if (!mode || !this.isHeaderCell(event.target) || event.button !== 0 || !event.isPrimary) {
      return false;
    }
    const edges = this.widths.edgesOf(mode);
    if (!edges) {
      return false;
    }
    const width = this.widths.widthAt(mode, edges, event.clientX);
    this.showDraft(mode.target, this.widths.draftWidths(mode, width));
    return true;
  }

  leave(): void {
    this.mode.set(null);
  }

  /**
   * What Ctrl+Enter resizes from the active cell: a resizable leaf header's column, or the
   * fragment of the active group cell when it spans a resizable column.
   */
  private activeSubject(): ResizeSubject | null {
    const active = this.port.focus.active();
    const { columnModel } = this.port;
    if (active?.kind === 'group') {
      const shownIds = columnModel.resolved().map((column) => column.id);
      const key = fragmentKeyOf(active, columnModel.headerPlan(), shownIds);
      return key === null ? null : this.widths.groupSubject(key);
    }
    const column =
      active?.kind === 'cell' && active.row === 0 ? columnModel.resolved()[active.column] : null;
    return column?.source.resizable ? this.widths.currentSubject(column) : null;
  }

  /** Whether `target` is in a leaf header or a group cell of this grid. */
  private isHeaderCell(target: EventTarget | null): boolean {
    const cell = this.port.ownFocusTarget(target);
    return (
      cell !== null && (cell.dataset['row'] === '0' || cell.hasAttribute('data-wj-grid-group'))
    );
  }

  /** Shows `widths` as the mode's draft. */
  private showDraft(target: HeaderTarget, widths: Readonly<Record<string, number>>): void {
    this.port.columnModel.setDraft({ target, widths, inMode: true });
  }

  /** Shows the stepped width; a step is announced after the keys stop, a limit at once. */
  private applyStep(
    mode: ResizeSubject,
    width: number,
    effect: Extract<ResizeEffect, { kind: 'step' | 'limit' }>,
  ): void {
    const texts = this.port.intl.texts();
    const header = mode.header;
    this.showDraft(mode.target, this.widths.draftWidths(mode, width));
    if (effect.kind === 'step') {
      this.port.announcer.announceLater(() => texts.columnWidth(header, this.widths.share(width)));
    } else {
      this.port.announcer.announce(
        effect.bound === 'min' ? texts.widthMinimum(header) : texts.widthMaximum(header),
      );
    }
    this.revealEdge(mode.target);
  }

  /** A draft, as a step: Escape still restores the widths the mode began with. */
  private applyFit(mode: ResizeSubject): void {
    const widths = this.widths.fitWidths(mode);
    if (widths === null) {
      return;
    }
    this.showDraft(mode.target, widths);
    this.port.announcer.cancel();
    this.port.announcer.announce(
      this.port.intl
        .texts()
        .widthFitted(mode.header, this.widths.share(subjectWidth(mode, widths))),
    );
    this.revealEdge(mode.target);
  }

  /** Escape in resize mode announces the width it puts back; the caller finishes. */
  private cancel(mode: ResizeSubject): void {
    this.port.announcer.announce(
      this.port.intl.texts().widthCancelled(mode.header, this.widths.share(mode.original)),
    );
  }

  /** Scrolls the grid sideways so the trailing edge of what is resized stays in view. */
  private revealEdge(target: HeaderTarget): void {
    afterNextRender(
      {
        write: () => {
          const cell = this.widths.cellOf(target);
          if (!cell) {
            return;
          }
          const box = this.port.host.getBoundingClientRect();
          const rect = cell.getBoundingClientRect();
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
