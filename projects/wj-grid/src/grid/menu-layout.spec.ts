import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { server } from 'vitest/browser';

import type { MenuItem } from '../core/contracts/menu-contributor';
import { appMenuItems } from '../features/menu/app-menu-items';
import { WjGridMenu } from '../features/menu/wj-grid-menu';
import { forceColors } from './testing/forced-colors';
import { iconIn } from './testing/icons';

/* The icons and the columns of a menu (#856, D7 and D8). Its keys are in wj-grid-menu.spec.ts. */

/** A square that fills its box. */
const SQUARE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M0 0h16v16H0z"/></svg>',
)}`;

const command = (label: string, more: Partial<MenuItem> = {}): MenuItem => ({
  id: label,
  label,
  kind: 'command',
  group: 'app',
  ...more,
});

@Component({
  imports: [WjGridMenu],
  template: `
    <wj-grid-menu
      target="name"
      label="Menu"
      idPrefix="m"
      [contributions]="[items()]"
      [anchor]="anchor"
    />
  `,
})
class LayoutHost {
  readonly items = signal<readonly MenuItem[]>([]);
  readonly anchor = () => ({ box: new DOMRect(40, 40, 0, 0), toggle: null });
}

async function show(items: readonly MenuItem[], dir = 'ltr'): Promise<HTMLElement[]> {
  const fixture = TestBed.createComponent(LayoutHost);
  const element = fixture.nativeElement as HTMLElement;
  element.dir = dir;
  fixture.componentInstance.items.set(items);
  await fixture.whenStable();
  return [...element.querySelectorAll<HTMLElement>('.item')];
}

const part = (item: HTMLElement, name: string): HTMLElement =>
  item.querySelector<HTMLElement>(`.${name}`)!;
const boxOf = (item: HTMLElement, name: string): DOMRect =>
  part(item, name).getBoundingClientRect();
const middleOf = ({ top, height }: DOMRect): number => top + height / 2;

describe('WjGridMenu, icons (#856, D8)', () => {
  it('shows the icon of an item, and the texts of all start at the same place', async () => {
    const [copy, plain] = await show([command('Copy', { icon: 'copy' }), command('Plain')]);

    expect(iconIn(copy)).toBe('copy');
    expect(iconIn(plain)).toBeNull();
    expect(boxOf(plain, 'label').left).toBe(boxOf(copy, 'label').left);
    expect(boxOf(copy, 'label').left - boxOf(copy, 'icon').right).toBeCloseTo(12);
    expect(boxOf(copy, 'icon').left - copy.getBoundingClientRect().left).toBeCloseTo(16);
  });

  it('has no column for icons when no item has one, or only an empty address', async () => {
    const [plain] = await show([command('Plain'), command('Empty', { iconUrl: '' })]);

    expect(plain.querySelector('.icon')).toBeNull();
    expect(boxOf(plain, 'label').left - plain.getBoundingClientRect().left).toBeCloseTo(16);
  });

  it('is never wider than the window, with a large text on a small screen', async () => {
    const root = document.documentElement;
    root.style.fontSize = `${window.innerWidth / 10}px`; // a small menu has 12 rem
    try {
      const [copy] = await show([command('Copy', { icon: 'copy' })]);
      expect(copy.closest('.menu')!.getBoundingClientRect().right).toBeLessThanOrEqual(
        window.innerWidth,
      );
    } finally {
      root.style.fontSize = '';
    }
  });

  it('puts the icon at the right from right to left', async () => {
    const [copy] = await show([command('Copy', { icon: 'copy' })], 'rtl');

    expect(boxOf(copy, 'icon').left - boxOf(copy, 'label').right).toBeCloseTo(12);
  });

  it('is on the first line of a label with a hint, and of one that wraps', async () => {
    const long = 'A label of many words that goes on another line '.repeat(8);
    const [hinted, wrapped] = await show([
      command('Pin', { icon: 'pin-left', hint: 'Not enough space' }),
      command(long, { icon: 'copy' }),
    ]);
    const lineMiddle = (item: HTMLElement): number => {
      const range = document.createRange();
      range.selectNodeContents(part(item, 'label'));
      return middleOf(range.getClientRects()[0]);
    };

    expect(Math.abs(middleOf(boxOf(hinted, 'icon')) - lineMiddle(hinted))).toBeLessThan(2);
    expect(Math.abs(middleOf(boxOf(wrapped, 'icon')) - lineMiddle(wrapped))).toBeLessThan(2);
    expect(boxOf(wrapped, 'label').height).toBeGreaterThan(30);
  });

  it('keeps the height of an item', async () => {
    const [copy, hinted] = await show([
      command('Copy', { icon: 'copy' }),
      command('Pin', { icon: 'pin-left', hint: 'Not enough space' }),
    ]);

    expect(copy.getBoundingClientRect().height).toBe(40);
    expect(boxOf(hinted, 'hint').top).toBeGreaterThanOrEqual(boxOf(hinted, 'label').bottom - 1);
  });

  it('marks the chosen radio at its end, and nothing moves when another is chosen', async () => {
    const [on, off, other] = await show([
      command('Up', { kind: 'radio', checked: true, icon: 'arrow-up' }),
      command('Down', { kind: 'radio', checked: false, icon: 'arrow-down' }),
      command('Remove', { icon: 'unsorted' }),
    ]);

    expect(iconIn(part(on, 'check'))).toBe('check');
    expect(iconIn(part(off, 'check'))).toBeNull();
    expect(on.getBoundingClientRect().right - boxOf(on, 'check').right).toBeCloseTo(16);
    for (const item of [off, other]) {
      expect(boxOf(item, 'label').width).toBe(boxOf(on, 'label').width);
    }
    expect(boxOf(on, 'check').left - boxOf(on, 'label').right).toBeCloseTo(12);
  });

  it('has no room for a check mark without radios', async () => {
    const [copy] = await show([command('Copy', { icon: 'copy' })]);

    expect(copy.querySelector('.check')).toBeNull();
  });

  it('is paler than the label at rest only', async () => {
    const [, copy, off] = await show([
      command('First'),
      command('Copy', { icon: 'copy' }),
      command('Off', { icon: 'paste', disabled: true }),
    ]);
    const opacity = (item: HTMLElement): string => getComputedStyle(part(item, 'icon')).opacity;

    expect(opacity(copy)).toBe('0.7');
    expect(opacity(off)).toBe('1');
    copy.focus();
    expect(opacity(copy)).toBe('1');
  });

  it('names an item by its label alone', async () => {
    const [copy] = await show([command('Copy', { icon: 'copy' })]);

    expect(copy.textContent!.trim()).toBe('Copy');
    expect(part(copy, 'icon').firstElementChild!.ariaHidden).toBe('true');
  });
});

describe('WjGridMenu, icons of the app (#856, D7)', () => {
  const appItems = (icon: string): readonly MenuItem[] =>
    appMenuItems([
      { label: 'First', run: () => undefined },
      { label: 'Archive', icon, run: () => undefined },
      { label: 'Off', icon, disabled: true, run: () => undefined },
    ]);

  it('are masks in the colour of the text', async () => {
    const [, archive] = await show(appItems(SQUARE));
    const style = getComputedStyle(part(archive, 'image'));

    expect(style.maskImage).toBe(`url("${SQUARE}")`);
    expect(style.maskSize).toBe('contain');
    expect(style.maskRepeat).toBe('no-repeat');
    expect(style.maskPosition).toMatch(/^(center|50% 50%)$/);
    expect(style.backgroundColor).toBe(getComputedStyle(archive).color);
    expect(boxOf(archive, 'image').width).toBe(16);
    expect(boxOf(archive, 'image').height).toBe(16);
  });

  it.each([
    ['a quote', 'a"b.svg', 'a%22b.svg'],
    ['a backslash', 'a\\b.svg', 'a%5Cb.svg'],
    ['line breaks', 'a\nb\rc\fd.svg', 'a%0Ab%0Dc%0Cd.svg'],
    ['the end of the string', 'a"); color: red; x: url("b', 'a%22); color: red; x: url(%22b'],
  ])('cannot end their address: %s', async (_, address, encoded) => {
    const [, archive] = await show(appItems(address));
    const image = part(archive, 'image');

    expect(image.style.maskImage).toBe(`url("${encoded}")`);
    expect(image.style.color).toBe('');
  });

  // Only Chromium lets a test force the colours.
  it.skipIf(server.browser !== 'chromium')('show in forced colours', async () => {
    await forceColors();
    const items = await show(appItems(SQUARE));
    const [, archive, off] = items;
    const fill = (item: HTMLElement): string =>
      getComputedStyle(part(item, 'image')).backgroundColor;
    const system = (name: string): string => {
      const probe = document.createElement('i');
      probe.style.cssText = `forced-color-adjust: none; color: ${name}`;
      document.body.append(probe);
      onTestFinished(() => probe.remove());
      return getComputedStyle(probe).color;
    };

    expect(fill(archive)).toBe(system('CanvasText'));
    expect(fill(off)).toBe(system('GrayText'));
    expect(getComputedStyle(part(archive, 'icon')).opacity).toBe('1');
    archive.focus();
    expect(fill(archive)).toBe(system('HighlightText'));
  });
});
