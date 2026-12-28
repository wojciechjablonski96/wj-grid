import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridColumn } from '@wojciechjablonski/grid-angular';
import { page } from 'vitest/browser';

import { gridElement, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      style="width: 40rem; height: 20rem"
      [columns]="columns()"
      [rows]="rows"
    />
  `,
})
class Host {
  readonly rows = people(3);
  readonly shortHeader = signal<string | undefined>('T');
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Tuesday', field: 'age', shortHeader: this.shortHeader() },
  ]);
}

describe('WjGrid: a short header (#296, D1)', () => {
  async function render(shortHeader: string | undefined): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Host);
    useGrid(fixture);
    fixture.componentInstance.shortHeader.set(shortHeader);
    await settle();
    return gridElement().querySelectorAll<HTMLElement>('[role=columnheader]')[1];
  }

  it('shows the short text, while the column keeps its name', async () => {
    const header = await render('T');

    expect(header.querySelector<HTMLElement>('.header-text')!.innerText).toBe('T');
    const name = header.querySelector<HTMLElement>('.visually-hidden')!;
    expect(name.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    await expect
      .element(page.getByRole('columnheader', { name: 'Tuesday', exact: true }))
      .toBe(header);
  });

  it('shows nothing for an empty text, and still has its name', async () => {
    const header = await render('');

    expect(header.querySelector<HTMLElement>('.header-text')!.innerText).toBe('');
    await expect
      .element(page.getByRole('columnheader', { name: 'Tuesday', exact: true }))
      .toBe(header);
  });

  it('shows the header without one', async () => {
    const header = await render(undefined);

    expect(header.textContent!.trim()).toBe('Tuesday');
    expect(header.querySelector('.visually-hidden')).toBeNull();
  });

  it('says the whole header in its tooltip', async () => {
    const header = await render('T');

    header.focus();
    await settle();

    const tooltip = gridElement().querySelector<HTMLElement>(':popover-open');
    expect(tooltip?.textContent).toBe('Tuesday');
  });
});
