import { WjGridColumn } from '../model/wj-grid-column';
import { canHide } from './can-hide';

const column = (id: string, hideable?: boolean): WjGridColumn<unknown> => ({
  id,
  header: id,
  hideable,
});

describe('canHide (#262, D4)', () => {
  it('allows a hideable column that is not the always-shown one', () => {
    expect(canHide(column('b', true), 'a')).toBe(true);
  });

  it('refuses a column that is not hideable', () => {
    expect(canHide(column('b', false), 'a')).toBe(false);
    expect(canHide(column('b'), 'a')).toBe(false);
  });

  it('refuses the always-shown column, even when it is hideable', () => {
    expect(canHide(column('a', true), 'a')).toBe(false);
  });

  it('allows a hideable column when no column is always shown', () => {
    expect(canHide(column('a', true), undefined)).toBe(true);
  });
});
