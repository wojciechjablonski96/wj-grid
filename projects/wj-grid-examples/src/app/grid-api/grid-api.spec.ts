import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { GridApi } from './grid-api';

describe('GridApi', () => {
  let fixture: ComponentFixture<GridApi>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(GridApi);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  async function press(name: string): Promise<void> {
    const buttons = [...example.querySelectorAll('button')];
    buttons.find((button) => button.textContent.trim() === name)!.click();
    await fixture.whenStable();
  }

  const rowCount = (): string =>
    example.querySelector('[role=treegrid]')!.getAttribute('aria-rowcount')!;

  it('closes and opens every group', async () => {
    await press('Close all');
    // The header and three roles.
    expect(rowCount()).toBe('4');

    await press('Open all');
    expect(rowCount()).toBe('12');
  });

  it('opens the filter of a column', async () => {
    await press('Filter by hours…');
    expect(document.querySelector('dialog[open], [role=dialog]')).not.toBeNull();
  });
});
