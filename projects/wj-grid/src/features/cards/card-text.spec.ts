import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { resolveColumn } from '../../core/logic/resolve-column';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { CardText } from './card-text';

interface Person {
  readonly name: string;
  readonly active: boolean;
}

const NAME: WjGridColumn<Person> = { id: 'name', header: 'Name', field: 'name' };
const ACTIVE: WjGridColumn<Person> = {
  id: 'active',
  header: 'Active',
  field: 'active',
  type: 'boolean',
};
const ANNA: Person = { name: 'Anna', active: true };

describe('CardText (#328, D4)', () => {
  const columns = [NAME, ACTIVE].map((column) => resolveColumn(column, 'en-US', WJ_GRID_EN.texts));
  const text = new CardText().transform(ANNA, columns);

  it('formats a value as its table cell does', () => {
    expect(text(NAME)).toBe('Anna');
    expect(text(ACTIVE)).toBe('Yes');
  });

  it('gives no text for a column the cards do not show', () => {
    expect(text({ id: 'hidden', header: 'Hidden' })).toBe('');
  });
});
