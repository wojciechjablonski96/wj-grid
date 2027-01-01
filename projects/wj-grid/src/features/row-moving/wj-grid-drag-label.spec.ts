import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGridDragLabel } from './wj-grid-drag-label';

describe('WjGridDragLabel (#947, D9)', () => {
  const point = signal({ x: 0, y: 0 });
  let fixture: ComponentFixture<WjGridDragLabel>;

  async function showAt(x: number, y: number, text = '3 rows'): Promise<DOMRect> {
    point.set({ x, y });
    fixture.componentRef.setInput('text', text);
    fixture.componentRef.setInput('point', point);
    await fixture.whenStable();
    return label().getBoundingClientRect();
  }

  const label = (): HTMLElement =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.drag-label')!;

  beforeEach(() => {
    fixture = TestBed.createComponent(WjGridDragLabel);
  });

  it('is above the page, next to the pointer, and goes with it', async () => {
    const { left, top } = await showAt(40, 50);
    expect([left, top]).toEqual([40, 62]);
    expect(label().matches(':popover-open')).toBe(true);
    expect(label().textContent).toBe('3 rows');
    expect(label().getAttribute('aria-hidden')).toBe('true');
    const moved = await showAt(45, 70);
    expect([moved.left, moved.top]).toEqual([45, 82]);
  });

  it('stays in the viewport, however long the name is', async () => {
    const { clientWidth, clientHeight } = document.documentElement;
    const box = await showAt(clientWidth - 5, clientHeight - 5, 'A long name '.repeat(20));
    expect(box.right).toBeLessThanOrEqual(clientWidth);
    expect(box.bottom).toBeLessThanOrEqual(clientHeight - 5);
    expect(box.width).toBeLessThanOrEqual(320);
  });

  it('lets the pointer through, to the rows under it', async () => {
    await showAt(40, 50);
    expect(getComputedStyle(label()).pointerEvents).toBe('none');
  });
});
