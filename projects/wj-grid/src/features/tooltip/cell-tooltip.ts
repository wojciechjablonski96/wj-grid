import type { TooltipCommands, TooltipSource } from '../../core/contracts/tooltip-commands';
import { isTruncated, placeTooltip } from '../../core/logic/placement';
import { listenToScrolls } from '../../core/logic/shadow-root';
import type { TooltipPort, TooltipText } from '../../core/contracts/tooltip-port';

/** How long the pointer rests on a truncated cell before its tooltip shows, in ms. */
const TOOLTIP_SHOW_DELAY = 500;
/** How long a tooltip stays after the pointer leaves, so the pointer can reach it, in ms. */
const TOOLTIP_HIDE_DELAY = 300;

function isHeader(cell: HTMLElement): boolean {
  return cell.getAttribute('role') === 'columnheader';
}

/**
 * A header's text sits in its own span, next to the sort indicator, and a group header's in its
 * sticky label: measure that.
 */
function headerTruncated(cell: HTMLElement): boolean {
  return isTruncated(cell.querySelector<HTMLElement>('.header-text') ?? cell);
}

/**
 * What a header's tooltip shows (D6), one line each: the full header when it cannot be read or has
 * nothing else to say, its description, its filter (#273). Plain text, never HTML.
 */
function headerLines(text: TooltipText, isWhole: boolean): readonly string[] {
  const about = [text.description, text.filter].filter((line) => !!line) as string[];
  return isWhole && about.length > 0 ? about : [text.header, ...about];
}

/** The full header text can be read in its cell. */
function isHeaderWhole(cell: HTMLElement, text: TooltipText | null): boolean {
  return !text?.isShortened && !headerTruncated(cell);
}

function lineIn(document: Document, className: string, text: string): Node {
  // A block by itself: the styles of the grid do not reach an element made here.
  const block = document.createElement('div');
  block.className = className;
  block.dir = 'auto';
  block.textContent = text;
  return block;
}

/**
 * The tooltip that shows the full text of a truncated cell or header, and a header's description
 * (#451): on pointer rest, on focus, and held back while a resize, a move or a menu is in progress.
 */
export class CellTooltip<T> implements TooltipCommands {
  /** The cell whose text the open tooltip shows. */
  private tooltipCell: HTMLElement | null = null;

  /** Opened by focus (it follows the cell when the grid scrolls) or by the pointer. */
  private tooltipByFocus = false;

  /** The cell a pointer rests on, waiting for the show delay. */
  private pendingTooltipCell: HTMLElement | null = null;

  private showTimer: ReturnType<typeof setTimeout> | undefined;

  private hideTimer: ReturnType<typeof setTimeout> | undefined;

  /** Escape closes the tooltip first, wherever focus is (WCAG 1.4.13); the next one goes on. */
  private readonly onTooltipEscape = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.tooltipCell) {
      event.preventDefault();
      event.stopPropagation();
      this.hideTooltip();
    }
  };

  /** Hears the scrolls while a tooltip is shown. */
  private scrolls = new AbortController();

  /**
   * A box around the grid scrolled, the page included (#268, D9): the tooltip follows its cell
   * or closes, as on a scroll of the grid. The grid's own scroll is handled by `onScroll`.
   */
  private readonly onOuterScroll = (event: Event): void => {
    if (event.target !== this.port.host) {
      this.onScroll();
    }
  };

  constructor(private readonly port: TooltipPort<T>) {}

  onPointerOver(event: PointerEvent): void {
    if (this.port.tooltip().nativeElement.contains(event.target as Node)) {
      // The pointer moved onto the tooltip: it stays open.
      clearTimeout(this.hideTimer);
      return;
    }
    if (this.port.gestures.tooltipSuppressed()) {
      return;
    }
    if (this.tooltipByFocus && this.tooltipCell) {
      // Keyboard first: a tooltip opened by focus stays on its cell, even when scrolling slides
      // another cell under a resting pointer (the browser then fires pointerover).
      return;
    }
    const cell = this.tooltipTarget(event.target);
    if (!cell) {
      // The cell that waited may have been replaced under the pointer, which sends no pointerout.
      this.dropPendingShow();
      return;
    }
    clearTimeout(this.hideTimer);
    if (cell === this.tooltipCell || cell === this.pendingTooltipCell) {
      return;
    }
    if (this.tooltipCell) {
      // Already open: follow the pointer to the next truncated cell at once.
      this.showTooltip(cell, 'pointer');
      return;
    }
    clearTimeout(this.showTimer);
    this.pendingTooltipCell = cell;
    this.showTimer = setTimeout(() => this.showTooltip(cell, 'pointer'), TOOLTIP_SHOW_DELAY);
  }

  onPointerOut(event: PointerEvent): void {
    const to = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    const inside = (element: HTMLElement | null): boolean => !!to && !!element?.contains(to);
    if (inside(this.port.tooltip().nativeElement) || inside(this.tooltipCell)) {
      return;
    }
    if (inside(this.pendingTooltipCell)) {
      return;
    }
    this.dropPendingShow();
    if (this.tooltipCell && !this.tooltipByFocus) {
      // A delay, so the pointer can move onto the tooltip and keep it open.
      clearTimeout(this.hideTimer);
      this.hideTimer = setTimeout(() => this.hideTooltip(), TOOLTIP_HIDE_DELAY);
    }
  }

  /**
   * A cell with a small chart (#890), a text cell (no template), a header or a group header of this
   * grid whose text is cut off or shortened (#296), or a header or group header with a description
   * (#451, D5) or a filter (#273); else null. Never a card, but that of a group that cannot be
   * selected (#785, D9): its text wraps, or its template takes care of what it cuts (#328, D11); nor
   * a detail (#287) or a full-width row (#288). A filter cell only while its value cannot be read.
   */
  tooltipTarget(target: EventTarget | null): HTMLElement | null {
    const cell = this.port.ownFocusTarget(target);
    if (!cell) {
      return null;
    }
    if (isOfTheApp(cell) || cell.dataset['wjGridFilter'] !== undefined) {
      // The control of a filter says the rest (#273, D13).
      return cell.dataset['wjGridProblem'] === undefined ? null : cell;
    }
    if (isHeader(cell)) {
      const text = this.port.headerText(cell);
      return text?.description || text?.filter || !isHeaderWhole(cell, text) ? cell : null;
    }
    if (cell.classList.contains('editing')) {
      // The line under the field says it (#280, D4).
      return null;
    }
    return hasMoreToSay(cell) || wordsOfDrawing(cell) || this.isTextCut(cell) ? cell : null;
  }

  /** The text of a data cell is cut off; a template takes care of what it cuts. */
  private isTextCut(cell: HTMLElement): boolean {
    const column = this.port.columnModel.resolved()[Number(cell.dataset['col'])];
    // A group row shows text of its own in a column with a template (#285).
    const isText = !column?.cell || cell.dataset['wjGridRowGroup'] !== undefined;
    // A label beside a button is cut by its own box (#293).
    const label = cell.querySelector<HTMLElement>('.value-text');
    return isText && (isTruncated(cell) || (label !== null && isTruncated(label)));
  }

  showTooltip(cell: HTMLElement, source: TooltipSource): void {
    if (this.port.menuStatus.isOpen()) {
      // It would cover the menu or the header it belongs to.
      return;
    }
    clearTimeout(this.hideTimer);
    this.dropPendingShow();
    if (!cell.isConnected) {
      // Rendered again while the pointer rested: it has no place to show next to.
      return;
    }
    const tip = this.port.tooltip().nativeElement;
    const text = isHeader(cell) ? this.port.headerText(cell) : null;
    const lines = text ? headerLines(text, isHeaderWhole(cell, text)) : this.cellLines(cell);
    tip.replaceChildren(...lines.map((line) => lineIn(tip.ownerDocument, 'tooltip-line', line)));
    const note = cell.dataset['wjGridNote'];
    if (note !== undefined) {
      tip.append(lineIn(tip.ownerDocument, 'tooltip-line tooltip-note', note));
    }
    if (!tip.matches(':popover-open')) {
      tip.showPopover();
    }
    this.tooltipCell = cell;
    this.tooltipByFocus = source === 'focus';
    this.positionTooltip();
    const doc = this.port.host.ownerDocument;
    doc.addEventListener('keydown', this.onTooltipEscape, true);
    // Again for another cell while one is shown.
    this.scrolls.abort();
    this.scrolls = new AbortController();
    listenToScrolls(this.port.host, this.onOuterScroll, this.scrolls.signal);
  }

  /**
   * What a data or filter cell says besides its note: its text, unless it can be read and there is
   * something else to say, then what is wrong with it. The words of a small chart stand for the text
   * (#890, D6): who sees the drawing cannot read its numbers.
   */
  private cellLines(cell: HTMLElement): readonly string[] {
    const isWhole = cell.dataset['wjGridFilter'] !== undefined || !this.isTextCut(cell);
    const text = isWhole && hasMoreToSay(cell) ? undefined : shownTextOf(cell);
    return [wordsOfDrawing(cell) ?? text, cell.dataset['wjGridProblem']].filter(
      (line) => line !== undefined,
    );
  }

  isOpenElsewhere(cell: HTMLElement): boolean {
    return this.tooltipCell !== null && this.tooltipCell !== cell;
  }

  hideTooltip(): void {
    clearTimeout(this.hideTimer);
    this.dropPendingShow();
    this.tooltipCell = null;
    const doc = this.port.host.ownerDocument;
    doc.removeEventListener('keydown', this.onTooltipEscape, true);
    this.scrolls.abort();
    const tip = this.port.tooltip().nativeElement;
    if (tip.matches(':popover-open')) {
      tip.hidePopover();
    }
  }

  /** Hides the tooltip of one cell; another cell's stays. */
  hideOf(cell: HTMLElement | null): void {
    if (cell !== null && this.tooltipCell === cell) {
      this.hideTooltip();
    }
  }

  /** Closes the tooltip when one is open; nothing otherwise. */
  hideIfOpen(): void {
    if (this.tooltipCell) {
      this.hideTooltip();
    }
  }

  /**
   * The grid scrolled: a pending show is dropped. A tooltip opened by focus follows its cell (a
   * reveal scroll just brought it in view); one opened by the pointer, or a cell scrolled out of
   * view, closes.
   */
  onScroll(): void {
    this.dropPendingShow();
    if (!this.tooltipCell) {
      return;
    }
    if (this.tooltipByFocus && this.inView(this.tooltipCell)) {
      this.positionTooltip();
    } else {
      this.hideTooltip();
    }
  }

  /**
   * The grid was drawn again, which may have moved the cell without a scroll (#991): a tooltip
   * opened by focus follows it. The browser tells by itself what is under the pointer now.
   */
  onRender(): void {
    if (this.tooltipCell && this.tooltipByFocus) {
      this.onScroll();
    }
  }

  /** The pointer no longer waits for a tooltip; an open one stays. */
  private dropPendingShow(): void {
    clearTimeout(this.showTimer);
    this.pendingTooltipCell = null;
  }

  private positionTooltip(): void {
    const cell = this.tooltipCell;
    if (!cell) {
      return;
    }
    const tip = this.port.tooltip().nativeElement;
    const page = this.port.host.ownerDocument.documentElement;
    const { top, left } = placeTooltip(
      cell.getBoundingClientRect(),
      { width: tip.offsetWidth, height: tip.offsetHeight },
      { width: page.clientWidth, height: page.clientHeight },
      4,
      this.port.isRtl(),
    );
    tip.style.top = top + 'px';
    tip.style.left = left + 'px';
  }

  private inView(cell: HTMLElement): boolean {
    const box = this.port.host.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    return (
      rect.bottom > box.top &&
      rect.top < box.bottom &&
      rect.right > box.left &&
      rect.left < box.right
    );
  }
}

/** A cell with a problem or a note (#892), which its text does not say. */
function hasMoreToSay({ dataset }: HTMLElement): boolean {
  return dataset['wjGridProblem'] !== undefined || dataset['wjGridNote'] !== undefined;
}

/** The words of the first small chart of a cell that has some. */
function wordsOfDrawing(cell: HTMLElement): string | null | undefined {
  return cell.querySelector('wj-grid-sparkline[aria-label]')?.ariaLabel;
}

/** The text of a cell, without what is said to screen readers alone. */
function shownTextOf(cell: HTMLElement): string {
  const copy = cell.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('.visually-hidden').forEach((hidden) => hidden.remove());
  return copy.textContent?.trim() ?? '';
}

/** A cell whose content wraps, or is the app's to cut. */
function isOfTheApp({ dataset }: HTMLElement): boolean {
  return ['wjGridCard', 'wjGridDetail', 'wjGridFullRow'].some(
    (name) => dataset[name] !== undefined,
  );
}
