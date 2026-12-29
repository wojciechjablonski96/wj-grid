import type {} from '@vitest/browser-playwright';
import { cdp, userEvent } from 'vitest/browser';
import { middle } from './mouse';

/**
 * Holds the button of the browser's own mouse down on `target` until the test ends, so that it is
 * `:active`, which no event from a script makes. Chromium only.
 */
export async function holdDown(target: HTMLElement): Promise<void> {
  await userEvent.hover(target);
  const at = inPage(middle(target));
  await sendMouse('mousePressed', at);
  onTestFinished(() => sendMouse('mouseReleased', at));
}

/** A point of the test's frame as a point of the page around it, which may show it smaller. */
function inPage({ clientX, clientY }: { clientX: number; clientY: number }): Point {
  const frame = window.frameElement!.getBoundingClientRect();
  const scale = frame.width / window.innerWidth;
  return { x: frame.left + clientX * scale, y: frame.top + clientY * scale };
}

interface Point {
  readonly x: number;
  readonly y: number;
}

async function sendMouse(type: 'mousePressed' | 'mouseReleased', at: Point): Promise<void> {
  await cdp().send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
}
