import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGridState } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';

import { KeepState } from './keep-state';

describe('KeepState', () => {
  let fixture: ComponentFixture<KeepState>;
  let example: HTMLElement;

  beforeEach(async () => {
    const saved: WjGridState = { sort: [{ columnId: 'hours', direction: 'desc' }] };
    localStorage.setItem('people-view', JSON.stringify(saved));
    fixture = TestBed.createComponent(KeepState);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => localStorage.clear());

  const sorted = (): string | null | undefined =>
    example.querySelector('[aria-sort]:not([aria-sort=none])')?.textContent;

  it('shows the grid as the reader left it', async () => {
    expect(sorted()).toContain('Hours');
  });

  it('starts afresh when what was saved cannot be read', async () => {
    localStorage.setItem('people-view', '{');
    const other = TestBed.createComponent(KeepState);
    await other.whenStable();
    expect((other.nativeElement as HTMLElement).textContent).toContain('Amara Osei');
  });

  it('forgets it on demand', async () => {
    example.querySelector('button')!.click();
    await fixture.whenStable();
    expect(sorted()).toBeUndefined();
    expect(localStorage.getItem('people-view')).toBeNull();
  });

  it('saves what the reader changes', async () => {
    await userEvent.click(example.querySelector('[role=columnheader]')!);
    await fixture.whenStable();
    expect(localStorage.getItem('people-view')).toContain('name');
  });
});
