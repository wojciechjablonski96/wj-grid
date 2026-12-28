import { Component, computed, inject, signal } from '@angular/core';
import {
  WJ_GRID_EN,
  WJ_GRID_IT,
  WjGrid,
  WjGridColumn,
  WjGridIntl,
} from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

/** The headers are yours to translate; the grid translates its own words. */
const HEADERS = {
  en: { name: 'Name', hired: 'Hired', hours: 'Hours' },
  it: { name: 'Nome', hired: 'Assunzione', hours: 'Ore' },
};

@Component({
  selector: 'example-language',
  imports: [WjGrid],
  templateUrl: './language.html',
  styleUrl: './language.scss',
})
export class Language {
  private readonly intl = inject(WjGridIntl);

  protected readonly language = signal<'en' | 'it'>('en');
  protected readonly people = PEOPLE;
  protected readonly columns = computed<readonly WjGridColumn<Person>[]>(() => {
    const { name, hired, hours } = HEADERS[this.language()];
    return [
      { id: 'name', header: name, field: 'name', rowHeader: true, sortable: true, minWidth: 10 },
      { id: 'hired', header: hired, field: 'hired', type: 'date', sortable: true, minWidth: 9.5 },
      { id: 'hours', header: hours, field: 'hours', type: 'number', sortable: true, minWidth: 8 },
    ];
  });
  protected readonly personId = (person: Person): number => person.id;

  constructor() {
    this.speak('en');
  }

  protected speak(language: 'en' | 'it'): void {
    this.language.set(language);
    this.intl.use(language === 'it' ? WJ_GRID_IT : WJ_GRID_EN);
  }
}
