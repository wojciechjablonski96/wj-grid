import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { SidePanel } from './side-panel';

describe('SidePanel', () => {
  let fixture: ComponentFixture<SidePanel>;
  let example: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(SidePanel);
    example = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('opens the filter of a column', async () => {
    example.querySelector<HTMLElement>('[data-filter="hours"]')!.click();
    await fixture.whenStable();
    expect(document.querySelector('dialog[open], [role=dialog]')).not.toBeNull();
  });
});
