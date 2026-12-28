import { Component, signal, type TemplateRef, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridColumn,
  type WjGridEditorContext,
} from '@wojciechjablonski/grid-angular';
import { cell, press, scrollInline, settle, useGrid } from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';
import { type Person, people } from './testing/people';

@Component({
  imports: [WjGrid],
  template: `
    <ng-template #own let-value><input [value]="value" /></ng-template>
    <wj-grid
      ariaLabel="People"
      style="height: 20rem; width: 20rem"
      pinColumns
      [columns]="columns()"
      [rows]="rows"
    />
  `,
})
class Host {
  readonly own = viewChild.required<TemplateRef<WjGridEditorContext<Person>>>('own');
  readonly rows = people(3);
  readonly columns = signal<readonly WjGridColumn<Person>[]>([]);
}

const PINNED = 0;
const EDITED = 1;

describe('WjGrid, an editor under a pinned column (#744)', () => {
  it.each(['of the grid', 'of the application'])('%s is covered by it', async (whose) => {
    const fixture = TestBed.createComponent(Host);
    useGrid(fixture);
    const host = fixture.componentInstance;
    fixture.detectChanges();
    host.columns.set([
      { id: 'name', header: 'Name', field: 'name', width: 8, pinned: 'start' },
      {
        id: 'city',
        header: 'City',
        field: 'city',
        width: 20,
        editable: true,
        editor: whose === 'of the grid' ? undefined : host.own(),
      },
      { id: 'more', header: 'More', field: 'name', width: 20 },
    ]);
    await settle();
    mouseDown(cell(2, EDITED));
    await release();
    await press('{F2}');
    expect(cell(2, EDITED).querySelector('input')).not.toBeNull();

    await scrollInline(100);
    const pinned = cell(2, PINNED).getBoundingClientRect();
    const editor = cell(2, EDITED).querySelector('input')!.getBoundingClientRect();
    const x = pinned.right - 20;
    expect(editor.left).toBeLessThan(x);
    expect(document.elementFromPoint(x, pinned.top + pinned.height / 2)).toBe(cell(2, PINNED));
  });
});
