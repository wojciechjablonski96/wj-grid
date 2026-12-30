import type {} from '@vitest/browser-playwright';
import { cdp, userEvent } from 'vitest/browser';
import { middle } from './mouse';

/* The browser's own mouse and finger, for what no event from a script does. Chromium only. */

/** A point of the test's frame, in the viewport. */
export interface ClientPoint {
  readonly clientX: number;
  readonly clientY: number;
}

interface PagePoint {
  readonly x: number;
  readonly y: number;
}

/** How many moves a drag has: a hand does not jump. */
const STEPS = 8;

/**
 * Holds the button of the browser's own mouse down on `target` until the test ends, so that it is
 * `:active`, which no event from a script makes.
 */
export async function holdDown(target: HTMLElement): Promise<void> {
  await userEvent.hover(target);
  const at = inPage(middle(target));
  await sendMouse('mousePressed', at);
  onTestFinished(() => sendMouse('mouseReleased', at));
}

/** Drags with the browser's own mouse; the pointer rests at `to` before the button is let go. */
export async function dragWithMouse(from: ClientPoint, to: ClientPoint): Promise<void> {
  await sendMouse('mouseMoved', inPage(from), 'none');
  await sendMouse('mousePressed', inPage(from));
  for (const point of between(from, to)) {
    await sendMouse('mouseMoved', inPage(point));
  }
  await sendMouse('mouseReleased', inPage(to));
}

/** Drags with a finger of the browser. */
export async function dragWithFinger(from: ClientPoint, to: ClientPoint): Promise<void> {
  await sendTouch('touchStart', [inPage(from)]);
  for (const point of between(from, to)) {
    await sendTouch('touchMove', [inPage(point)]);
  }
  await sendTouch('touchEnd', []);
}

function between(from: ClientPoint, to: ClientPoint): readonly ClientPoint[] {
  return Array.from({ length: STEPS }, (_, index) => {
    const share = (index + 1) / STEPS;
    return {
      clientX: from.clientX + (to.clientX - from.clientX) * share,
      clientY: from.clientY + (to.clientY - from.clientY) * share,
    };
  });
}

/** A point of the test's frame as a point of the page around it, which may show it smaller. */
function inPage({ clientX, clientY }: ClientPoint): PagePoint {
  const frame = window.frameElement!.getBoundingClientRect();
  const scale = frame.width / window.innerWidth;
  return { x: frame.left + clientX * scale, y: frame.top + clientY * scale };
}

async function sendMouse(
  type: 'mousePressed' | 'mouseMoved' | 'mouseReleased',
  at: PagePoint,
  button: 'left' | 'none' = 'left',
): Promise<void> {
  const buttons = type === 'mouseMoved' && button === 'left' ? 1 : undefined;
  await cdp().send('Input.dispatchMouseEvent', { type, ...at, button, buttons, clickCount: 1 });
}

async function sendTouch(
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  touchPoints: PagePoint[],
): Promise<void> {
  await cdp().send('Input.dispatchTouchEvent', { type, touchPoints });
}
