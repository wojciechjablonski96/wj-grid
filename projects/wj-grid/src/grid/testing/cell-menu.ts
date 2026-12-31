import { gridElement, pointerOn, settle } from './grid-dom';
import { middle, mouseDown } from './mouse';

/* The menu of a cell (#278), opened as people do. */

/** A bit more than a finger is held for the menu. */
export const TOUCH_HOLD = 550;

/** The `contextmenu` of a browser; whether the grid took it. */
export async function contextMenu(target: Element): Promise<boolean> {
  const at = { ...middle(target), button: 2, bubbles: true, cancelable: true };
  const event = new MouseEvent('contextmenu', at);
  target.dispatchEvent(event);
  await settle();
  return event.defaultPrevented;
}

export async function rightClick(target: HTMLElement): Promise<boolean> {
  mouseDown(target, { button: 2, buttons: 2 });
  return contextMenu(target);
}

const TOUCH = { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true };

export function touchDown(target: HTMLElement, init: PointerEventInit = {}): void {
  pointerOn(target, 'pointerdown', { ...TOUCH, ...middle(target), button: 0, buttons: 1, ...init });
}

export function menuItems(): HTMLElement[] {
  return [...gridElement().querySelectorAll<HTMLElement>('wj-grid-menu [role^="menuitem"]')];
}

/** The labels of the open menu, without their hints. */
export function menuLabels(): string[] {
  return menuItems().map((item) => {
    const label = document.getElementById(item.getAttribute('aria-labelledby') ?? '');
    return (label ?? item).textContent!.trim();
  });
}
