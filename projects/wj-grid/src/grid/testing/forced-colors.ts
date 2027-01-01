import type {} from '@vitest/browser-playwright';
import { cdp } from 'vitest/browser';

/** Shows the page in forced colours, as Windows high contrast does, until the test ends. */
export async function forceColors(): Promise<void> {
  await emulateForcedColors('active');
  onTestFinished(() => emulateForcedColors('none'));
}

/** A colour of the system, such as `CanvasText`, as `getComputedStyle` writes it. */
export function systemColor(name: string): string {
  const probe = document.createElement('span');
  probe.style.color = name;
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

async function emulateForcedColors(value: 'active' | 'none'): Promise<void> {
  await cdp().send('Emulation.setEmulatedMedia', {
    features: [{ name: 'forced-colors', value }],
  });
}
