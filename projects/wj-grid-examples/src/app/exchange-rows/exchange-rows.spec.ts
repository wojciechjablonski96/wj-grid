import { TestBed } from '@angular/core/testing';

import { ExchangeRows } from './exchange-rows';

describe('ExchangeRows', () => {
  it('takes a task from one list and puts it in the other', async () => {
    const fixture = TestBed.createComponent(ExchangeRows);
    await fixture.whenStable();
    const example = fixture.nativeElement as HTMLElement;
    const [task] = fixture.componentInstance['today']();

    fixture.componentInstance['receive']({
      from: 'today',
      rows: [task],
      anchor: null,
      side: 'after',
      changes: [],
    });
    await fixture.whenStable();

    const [today, later] = example.querySelectorAll('wj-grid');
    expect(today.textContent).not.toContain('Open the store');
    expect(later.textContent).toContain('Open the store');
  });
});
