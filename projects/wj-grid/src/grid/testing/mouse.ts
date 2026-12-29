import { SPEC_POINTER_ID, focusInPlace, frames, pointerOn, settle } from './grid-dom';

/* A mouse whose button stays down over several cells (#276). */

/** The centre of an element, in the viewport. */
export function middle(element: Element): { clientX: number; clientY: number } {
  const box = element.getBoundingClientRect();
  return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
}

export const MOUSE = {
  pointerId: SPEC_POINTER_ID,
  pointerType: 'mouse',
  isPrimary: true,
  bubbles: true,
};

/** A press as the browser sends it: the pointer event, the mouse event, then focus. */
export function mouseDown(target: HTMLElement, init: PointerEventInit = {}): MouseEvent {
  const at = { ...MOUSE, ...middle(target), button: 0, buttons: 1, ...init };
  pointerOn(target, 'pointerdown', at);
  const down = new MouseEvent('mousedown', { ...at, cancelable: true });
  target.dispatchEvent(down);
  if (!down.defaultPrevented) {
    focusInPlace(target);
  }
  return down;
}

export async function moveTo(
  point: { clientX: number; clientY: number },
  buttons = 1,
): Promise<void> {
  pointerOn(document.body, 'pointermove', { ...MOUSE, ...point, buttons });
  await frames(2);
  await settle();
}

export async function release(): Promise<void> {
  pointerOn(document.body, 'pointerup', { ...MOUSE, buttons: 0 });
  await settle();
}
