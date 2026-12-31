import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { WjGridIntl } from '../../core/angular/wj-grid-intl';
import { WJ_GRID_IT } from '../../core/i18n/wj-grid-texts';
import type { WjGridSparklineType } from '../../core/model/wj-grid-sparkline';
import { WjGridSparkline } from './wj-grid-sparkline';

/* The drawing by itself, on a page (#890). In a grid: `grid/cell-sparkline.spec.ts`. */

type Values = readonly (number | null | undefined)[] | null | undefined;

@Component({
  imports: [WjGridSparkline],
  template: `
    <div style="width: 10rem; line-height: 2.5rem; overflow: hidden" [attr.dir]="dir()">
      <wj-grid-sparkline
        [max]="max()"
        [min]="min()"
        [text]="text()"
        [type]="type()"
        [values]="values()"
      />
    </div>
    <div style="display: flex; width: 10rem">
      <span style="width: 3rem">18</span><wj-grid-sparkline class="beside" [values]="values()" />
    </div>
    <div style="display: flex; flex-direction: column; width: 10rem">
      <span>Sales</span><wj-grid-sparkline class="under" [values]="values()" />
    </div>
    <div style="display: flex; flex-direction: column; height: 10rem">
      <span>Sales</span><wj-grid-sparkline class="under" [values]="values()" />
    </div>
    <wj-grid-sparkline class="taller" style="min-block-size: 3rem" [values]="values()" />
  `,
})
class SparklineHost {
  readonly values = signal<Values>([0, 10]);
  readonly type = signal<WjGridSparklineType>('line');
  readonly min = signal<number | undefined>(undefined);
  readonly max = signal<number | undefined>(undefined);
  readonly text = signal<string | undefined>(undefined);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
}

async function show(configure: (host: SparklineHost) => void = () => undefined) {
  const fixture = TestBed.createComponent(SparklineHost);
  configure(fixture.componentInstance);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  const drawing = page.querySelector<HTMLElement>('wj-grid-sparkline')!;
  const paths = () =>
    [...drawing.querySelectorAll('path')].map((path) => path.getAttribute('d') ?? '');
  const change = async (to: (host: SparklineHost) => void) => {
    to(fixture.componentInstance);
    await fixture.whenStable();
  };
  return { page, drawing, paths, change };
}

describe('WjGridSparkline (#890)', () => {
  it('draws a line, on the scale that the app gives', async () => {
    const { paths, change } = await show();
    expect(paths()).toEqual(['M25 100L75 0']);

    await change((host) => {
      host.min.set(0);
      host.max.set(20);
    });
    expect(paths()).toEqual(['M25 100L75 50']);
  });

  it('draws an area as a wash under a line, and columns as one path', async () => {
    const { drawing, paths, change } = await show((host) => host.type.set('area'));
    expect(paths()).toEqual(['M25 100L75 0L75 100L25 100Z', 'M25 100L75 0']);
    expect(getComputedStyle(drawing.querySelector('path')!).fillOpacity).toBe('0.15');

    await change((host) => host.type.set('columns'));
    expect(paths()).toHaveLength(1);
    expect(getComputedStyle(drawing.querySelector('path')!).fillOpacity).toBe('1');
  });

  it('draws another list, and not one that is changed in place', async () => {
    const values = [0, 10];
    const { paths, change } = await show((host) => host.values.set(values));
    const before = paths();

    values.push(5);
    await change((host) => host.values.set(values));
    expect(paths()).toEqual(before);

    await change((host) => host.values.set([...values]));
    expect(paths()).not.toEqual(before);
  });

  it('is an image whose label is its words, in the language of the grid', async () => {
    const { drawing, change } = await show((host) => host.values.set([3, 1.5]));
    expect(drawing.getAttribute('role')).toBe('img');
    expect(drawing.getAttribute('aria-hidden')).toBeNull();
    expect(drawing.getAttribute('aria-label')).toBe(
      '2 values: first 3, last 1.5, lowest 1.5, highest 3',
    );

    await change(() => TestBed.inject(WjGridIntl).use(WJ_GRID_IT));
    expect(drawing.getAttribute('aria-label')).toContain('ultimo 1,5');
  });

  it('takes the words of the app', async () => {
    const { drawing } = await show((host) => host.text.set('Rising'));
    expect(drawing.getAttribute('aria-label')).toBe('Rising');
  });

  it('is hidden from assistive technology without words', async () => {
    const { drawing, paths, change } = await show((host) => host.values.set(null));
    expect(paths()).toEqual([]);
    expect(drawing.hasAttribute('role')).toBe(false);
    expect(drawing.hasAttribute('aria-label')).toBe(false);
    expect(drawing.getAttribute('aria-hidden')).toBe('true');

    await change((host) => {
      host.values.set([1, 2]);
      host.text.set('');
    });
    expect(paths()).toHaveLength(1);
    expect(drawing.hasAttribute('role')).toBe(false);
    expect(drawing.getAttribute('aria-hidden')).toBe('true');
  });

  it('fills the width of its box, in the middle of its line', async () => {
    const { drawing } = await show();
    const box = drawing.parentElement!.getBoundingClientRect();
    const own = drawing.getBoundingClientRect();
    expect(own.width).toBe(box.width);
    expect(own.height).toBe(20);
    expect(box.height).toBeCloseTo(40);
    expect(own.top - box.top).toBeCloseTo(box.bottom - own.bottom);
  });

  it('takes the rest of a line beside a text', async () => {
    const { page } = await show();
    expect(page.querySelector('.beside')!.getBoundingClientRect().width).toBeCloseTo(7 * 16);
  });

  it('keeps its height under a text, unless the app says a greater one', async () => {
    const { page } = await show();
    const heights = (selector: string) =>
      [...page.querySelectorAll(selector)].map((box) => box.getBoundingClientRect().height);
    expect(heights('.under')).toEqual([20, 20]);
    expect(heights('.under svg')).toEqual([20, 20]);
    expect(heights('.taller, .taller svg')).toEqual([48, 48]);
  });

  it('keeps its line whole at the edges, as thick as said whatever the width', async () => {
    const { drawing } = await show();
    expect(getComputedStyle(drawing.querySelector('svg')!).overflow).toBe('visible');
    const line = getComputedStyle(drawing.querySelector('path')!);
    expect(line.strokeWidth).toBe('1.5px');
    expect(line.vectorEffect).toBe('non-scaling-stroke');
  });

  it('begins where the writing begins', async () => {
    const { drawing, change } = await show((host) => {
      host.type.set('columns');
      host.values.set([10, null, null, null]);
    });
    const middle = () => {
      const { left, right } = drawing.querySelector('path')!.getBoundingClientRect();
      const box = drawing.getBoundingClientRect();
      return ((left + right) / 2 - box.left) / box.width;
    };
    expect(middle()).toBeCloseTo(0.125);
    await change((host) => host.dir.set('rtl'));
    expect(middle()).toBeCloseTo(0.875);
  });

  it('has the colour that the app sets on it', async () => {
    const { drawing } = await show((host) => host.type.set('columns'));
    drawing.style.setProperty('--wj-grid-sparkline-color', 'rgb(1, 2, 3)');
    expect(getComputedStyle(drawing.querySelector('path')!).fill).toBe('rgb(1, 2, 3)');
  });
});
