import { Component, Signal, TemplateRef, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid';

interface Person {
  id: number;
  name: string;
  age: number;
}

@Component({
  imports: [WjGrid],
  template: `<wj-grid [columns]="columns" [rows]="rows()" [rowId]="rowId()" />`,
})
class Host {
  columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Age', field: 'age', type: 'number' },
  ];
  readonly rows = signal<readonly Person[]>([
    { id: 1, name: 'Ada', age: 36 },
    { id: 2, name: 'Alan', age: 41 },
  ]);
  readonly rowId = signal<((row: Person) => number) | undefined>((row) => row.id);
}

@Component({
  imports: [WjGrid],
  template: `<wj-grid [columns]="columns" [rows]="rows" />`,
})
class SignalHost {
  columns: readonly WjGridColumn<Person>[] = [{ id: 'name', header: 'Name', field: 'name' }];
  rows: Signal<readonly Person[]> = signal([{ id: 1, name: 'Grace', age: 85 }]);
}

@Component({
  imports: [WjGrid],
  template: `
    <ng-template #bold let-value let-row="row"
      ><b>{{ value }}</b> ({{ row.id }})</ng-template
    >
    <wj-grid [columns]="columns()" [rows]="rows" />
  `,
})
class TemplateHost {
  private readonly bold = viewChild.required<TemplateRef<never>>('bold');
  readonly rows: readonly Person[] = [{ id: 7, name: 'Edsger', age: 72 }];
  columns(): readonly WjGridColumn<Person>[] {
    return [{ id: 'name', header: 'Name', field: 'name', cell: this.bold() as never }];
  }
}

function texts(root: HTMLElement, selector: string): string[] {
  return Array.from(root.querySelectorAll(selector), (e) => e.textContent?.trim() ?? '');
}

describe('WjGrid', () => {
  it('shows a header per column and a row per item', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;

    expect(texts(root, '[role=columnheader]')).toEqual(['Name', 'Age']);
    expect(texts(root, '[role=cell]')).toEqual(['Ada', '36', 'Alan', '41']);
  });

  it('accepts the rows as a signal', async () => {
    const fixture = TestBed.createComponent(SignalHost);
    await fixture.whenStable();

    expect(texts(fixture.nativeElement, '[role=cell]')).toEqual(['Grace']);
  });

  it('keeps a row element when the data is replaced and the row id is the same', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const alan = root.querySelectorAll('[role=row]')[2];

    fixture.componentInstance.rows.set([
      { id: 2, name: 'Alan', age: 42 },
      { id: 1, name: 'Ada', age: 37 },
    ]);
    await fixture.whenStable();

    const rows = root.querySelectorAll('[role=row]');
    expect(rows[1]).toBe(alan);
    expect(texts(root, '[role=cell]')).toEqual(['Alan', '42', 'Ada', '37']);
  });

  it('replaces the row elements when there is no row id and the objects are new', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.rowId.set(undefined);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const ada = root.querySelectorAll('[role=row]')[1];

    fixture.componentInstance.rows.set([{ id: 1, name: 'Ada', age: 37 }]);
    await fixture.whenStable();

    expect(root.querySelectorAll('[role=row]')[1]).not.toBe(ada);
  });

  it('renders a cell template with the value, the row and the column', async () => {
    const fixture = TestBed.createComponent(TemplateHost);
    await fixture.whenStable();

    const cell = fixture.nativeElement.querySelector('[role=cell]');
    expect(cell.querySelector('b').textContent).toBe('Edsger');
    expect(cell.textContent.trim()).toBe('Edsger (7)');
  });
});
