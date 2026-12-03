import { descriptionOf, repeatsHeader } from './header-description';

describe('header description (#451, D4)', () => {
  it('is none when unset or empty', () => {
    expect(descriptionOf({ header: 'Q1' })).toBeNull();
    expect(descriptionOf({ header: 'Q1', headerDescription: '' })).toBeNull();
    expect(descriptionOf({ header: 'Q1', headerDescription: '  ' })).toBeNull();
  });

  it('is the trimmed text otherwise', () => {
    expect(descriptionOf({ header: 'Q1', headerDescription: ' First quarter ' })).toBe(
      'First quarter',
    );
  });

  it('is ignored when it repeats the header', () => {
    const repeated = { header: 'Total ', headerDescription: ' Total' };
    expect(descriptionOf(repeated)).toBeNull();
    expect(repeatsHeader(repeated)).toBe(true);
    expect(repeatsHeader({ header: 'Total', headerDescription: 'Sum' })).toBe(false);
    expect(repeatsHeader({ header: 'Total' })).toBe(false);
  });
});
