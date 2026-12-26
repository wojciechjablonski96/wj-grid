import type { MenuPressPort } from '../../core/contracts/menu-press-port';
import { isInWidget, isOnRowHandle, isOnSelector } from '../../core/logic/grid-widgets';
import type { Box } from '../../core/logic/placement';

/** How long a finger is held, in ms, as Android does. */
const LONG_PRESS = 500;

/** How far a held finger may move, in px. */
const HOLD_TOLERANCE = 10;

/** The last press, until a key is pressed. */
interface Press {
  readonly pointerId: number;
  readonly cell: HTMLElement | null;
  readonly x: number;
  readonly y: number;
  /** Text of the cell was marked already: a browser may mark a word at a right click itself. */
  readonly isOnMarkedText: boolean;
  readonly isTouch: boolean;
}

/**
 * What opens a menu but the keys (#278, D3 and D4): the browser's `contextmenu`, and a finger held on
 * a cell, which iOS does not tell. Whichever comes first opens it.
 */
export class MenuPress {
  private press: Press | null = null;

  /** Ends what follows the finger that is down; `null` without one. */
  private hold: AbortController | null = null;

  /** The held finger opened a menu, and is still down. */
  private isOpenedByFinger = false;

  constructor(private readonly port: MenuPressPort) {}

  onPointerDown(event: PointerEvent): void {
    const isSecondFinger = this.hold !== null && !event.isPrimary;
    this.stopHolding();
    const cell = this.port.ownFocusTarget(event.target);
    this.press = {
      pointerId: event.pointerId,
      cell,
      x: event.clientX,
      y: event.clientY,
      isOnMarkedText: cell !== null && hasMarkedText(cell),
      isTouch: event.pointerType === 'touch',
    };
    const canHold = this.press.isTouch && event.isPrimary && !isSecondFinger;
    if (canHold && cell && !this.port.isCovered() && !isBrowsers(event.target, cell)) {
      this.startHolding(this.press, cell);
    }
  }

  /** A `contextmenu` after a key belongs to no press. */
  onKeydown(): void {
    this.press = null;
  }

  onContextMenu(event: MouseEvent): void {
    // Of the press or the key that opened the menu, or on the menu itself.
    if (this.port.isCovered()) {
      event.preventDefault();
      return;
    }
    const cell = this.port.ownFocusTarget(event.target);
    if (!cell || this.press?.isOnMarkedText || isBrowsers(event.target, cell)) {
      return;
    }
    const point = this.press ? pointBox(event.clientX, event.clientY) : null;
    if (this.port.openMenu(cell, point)) {
      event.preventDefault();
      this.onOpened();
    }
  }

  /** The grid goes away. */
  destroy(): void {
    this.stopHolding();
  }

  private startHolding(press: Press, cell: HTMLElement): void {
    const page = this.port.host.ownerDocument;
    const hold = new AbortController();
    this.hold = hold;
    const giveUp = (): void => {
      if (!this.isOpenedByFinger) {
        this.stopHolding();
      }
    };
    const onMove = (event: PointerEvent): void => {
      const isSame = event.pointerId === press.pointerId;
      if (isSame && Math.hypot(event.clientX - press.x, event.clientY - press.y) > HOLD_TOLERANCE) {
        giveUp();
      }
    };
    const options = { signal: hold.signal, capture: true };
    page.addEventListener('pointermove', onMove, options);
    for (const type of ['pointerup', 'pointercancel', 'pointerdown', 'scroll']) {
      page.addEventListener(type, giveUp, options);
    }
    // The `touchend` that follows does not come when the pressed cell is gone by now.
    const onLift = (): void => {
      setTimeout(() => {
        if (this.hold === hold) {
          this.stopHolding();
        }
      });
    };
    page.addEventListener('pointerup', onLift, options);
    page.addEventListener('pointercancel', onLift, options);
    // From the start of the touch: iOS does not heed a listener added in the middle of one.
    for (const type of ['touchmove', 'touchend', 'touchcancel']) {
      page.addEventListener(type, (event) => this.onTouch(event), { ...options, passive: false });
    }
    const timer = setTimeout(() => {
      // Unless the browser's `contextmenu` came first.
      if (this.isOpenedByFinger) {
        return;
      }
      if (!this.port.isCovered() && this.port.openMenu(cell, pointBox(press.x, press.y))) {
        this.onOpened();
      } else {
        this.stopHolding();
      }
    }, LONG_PRESS);
    hold.signal.addEventListener('abort', () => clearTimeout(timer));
  }

  private stopHolding(): void {
    this.hold?.abort();
    this.hold = null;
    this.isOpenedByFinger = false;
  }

  private onOpened(): void {
    this.isOpenedByFinger = this.hold !== null;
    if (this.isOpenedByFinger) {
      this.port.swallowClick();
    }
  }

  /**
   * Once the menu is open, the finger that opened it must not scroll it away, nor press what is
   * under it when it is lifted: focus stays in the menu.
   */
  private onTouch(event: Event): void {
    if (!this.isOpenedByFinger) {
      return;
    }
    if (event.cancelable) {
      event.preventDefault();
    }
    if (event.type !== 'touchmove') {
      this.stopHolding();
    }
  }
}

/** On a widget of the cell, such as a link, the browser has more to offer. */
function isBrowsers(target: EventTarget | null, cell: HTMLElement): boolean {
  const isOnRowControl = isOnSelector(target) || isOnRowHandle(target);
  return target instanceof Element && isInWidget(target, cell) && !isOnRowControl;
}

function hasMarkedText(cell: HTMLElement): boolean {
  const marked = cell.ownerDocument.getSelection();
  return marked !== null && !marked.isCollapsed && cell.contains(marked.anchorNode);
}

function pointBox(x: number, y: number): Box {
  return { top: y, bottom: y, left: x, right: x };
}
