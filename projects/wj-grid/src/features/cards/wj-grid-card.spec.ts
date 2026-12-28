import { NgTemplateOutlet } from '@angular/common';
import { Component, contentChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { WjGridCardContext } from '../../core/angular/wj-grid-card';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { WjGridCard } from './wj-grid-card';

interface Person {
  readonly name: string;
}

const NAME: WjGridColumn<Person> = { id: 'name', header: 'Name', field: 'name' };
const ANNA: Person = { name: 'Anna' };

/** Stands for the grid: it reads the directive and draws its template with a card's context. */
@Component({
  selector: 'wj-card-host',
  imports: [NgTemplateOutlet],
  template: `<ng-container *ngTemplateOutlet="card().template; context: context" />`,
})
class CardHost {
  readonly card = contentChild.required<WjGridCard<Person>>(WjGridCard);
  readonly context: WjGridCardContext<Person> = {
    $implicit: ANNA,
    row: ANNA,
    columns: [NAME],
    text: (column) => `${column.header}: ${ANNA.name}`,
    section: 'data',
  };
}

@Component({
  imports: [CardHost, WjGridCard],
  template: `
    <wj-card-host>
      <ng-template
        let-person
        let-row="row"
        let-columns="columns"
        let-text="text"
        let-section="section"
        wjGridCard
      >
        {{ person.name }}|{{ row.name }}|{{ text(columns[0]) }}|{{ section }}
      </ng-template>
    </wj-card-host>
  `,
})
class App {}

/** Compiles only when the rows give `let-person` its type: `name` is then a string. */
@Component({
  imports: [CardHost, WjGridCard],
  template: `
    <wj-card-host>
      <ng-template let-person [wjGridCard]="people">{{ initialOf(person) }}</ng-template>
    </wj-card-host>
  `,
})
class TypedApp {
  readonly people: readonly Person[] = [ANNA];

  initialOf(person: Person): string {
    return person.name.charAt(0);
  }
}

describe('WjGridCard (#328, D4)', () => {
  it('gives the grid the template, drawn with the context of one row', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent.trim()).toBe('Anna|Anna|Name: Anna|data');
  });

  it('takes the rows for their type only', async () => {
    const fixture = TestBed.createComponent(TypedApp);
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent.trim()).toBe('A');
  });

  it('narrows the context to the shape of a card context', () => {
    const guard: (card: WjGridCard<Person>, context: unknown) => boolean =
      WjGridCard.ngTemplateContextGuard;
    const context: unknown = { row: ANNA };

    if (WjGridCard.ngTemplateContextGuard({} as WjGridCard<Person>, context)) {
      expectTypeOf(context).toEqualTypeOf<WjGridCardContext<Person>>();
    }
    expect(guard({} as WjGridCard<Person>, context)).toBe(true);
  });
});
