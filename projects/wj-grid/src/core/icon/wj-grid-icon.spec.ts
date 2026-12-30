import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ICON_PATHS, type IconName } from '../logic/icon-paths';
import { WjGridIcon } from './wj-grid-icon';

/* One icon of the set (#856, D1, D5). */

@Component({
  imports: [WjGridIcon],
  template: `
    <button type="button" aria-label="Open" style="color: rgb(1, 2, 3)" [attr.dir]="dir()">
      <wj-grid-icon [name]="name()" />
    </button>
  `,
})
class IconHost {
  readonly name = signal<IconName>('filter');
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
}

async function show(name: IconName, dir: 'ltr' | 'rtl' = 'ltr') {
  const fixture = TestBed.createComponent(IconHost);
  fixture.componentInstance.name.set(name);
  fixture.componentInstance.dir.set(dir);
  await fixture.whenStable();
  const icon = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('wj-grid-icon')!;
  return { fixture, icon, svg: icon.querySelector('svg')! };
}

describe('WjGridIcon (#856)', () => {
  it('draws the path of its name, and another one when the name changes', async () => {
    const { fixture, svg } = await show('filter');
    const path = svg.querySelector('path')!;
    expect(path.getAttribute('d')).toBe(ICON_PATHS.filter);

    fixture.componentInstance.name.set('close');
    await fixture.whenStable();

    expect(path.getAttribute('d')).toBe(ICON_PATHS.close);
  });

  it('is decoration: assistive technology does not see it', async () => {
    const { icon } = await show('filter');

    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.textContent).toBe('');
  });

  it('is 1 rem square, whatever the font around it', async () => {
    const { icon, svg } = await show('filter');
    icon.parentElement!.style.font = '30px / 3 serif';

    for (const { width, height } of [icon.getBoundingClientRect(), svg.getBoundingClientRect()]) {
      expect(width).toBeCloseTo(16);
      expect(height).toBeCloseTo(16);
    }
  });

  it('is a line in the colour of the text around it; a dotted one is thicker', async () => {
    const plain = getComputedStyle((await show('filter')).svg);
    expect(plain.stroke).toBe('rgb(1, 2, 3)');
    expect(plain.fill).toBe('none');
    expect(parseFloat(plain.strokeWidth)).toBe(1.5);

    expect(parseFloat(getComputedStyle((await show('grip')).svg).strokeWidth)).toBe(2);
  });

  it('mirrors, from right to left only, what has a direction along the line', async () => {
    const scaleOf = async (name: IconName, dir: 'ltr' | 'rtl') =>
      getComputedStyle((await show(name, dir)).svg).scale;

    expect(await scaleOf('chevron-right', 'rtl')).toBe('-1 1');
    expect(await scaleOf('chevron-right', 'ltr')).toBe('none');
    expect(await scaleOf('pin-left', 'rtl')).toBe('none');
    expect(await scaleOf('undo', 'rtl')).toBe('none');
  });
});
