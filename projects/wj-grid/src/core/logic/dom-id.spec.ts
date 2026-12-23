import { domIdPart } from './dom-id';

describe('domIdPart (#548)', () => {
  it('leaves a plain id as it is', () => {
    expect(domIdPart('joined-on_2.a')).toBe('joined-on_2.a');
  });

  it('leaves no white space, which would split a list of ids', () => {
    expect(domIdPart('last name\there\n')).not.toMatch(/\s/);
  });

  it('keeps different ids different', () => {
    const ids = ['a b', 'a_b', 'a%20b', 'ab', 'a  b'];

    expect(new Set(ids.map(domIdPart)).size).toBe(ids.length);
  });
});
