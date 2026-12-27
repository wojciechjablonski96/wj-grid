import assert from 'node:assert/strict';
import { test } from 'node:test';

import { referencePages } from './api-pages.mjs';

const item = (name, more = {}) => ({
  name,
  group: 'types',
  signature: `interface ${name}`,
  comment: 'A thing.',
  members: [],
  ...more,
});

const member = (name, more = {}) => ({
  name,
  role: 'property',
  type: 'string',
  comment: 'A part.',
  ...more,
});

test('a type links to the exports in it', () => {
  const { pages, problems } = referencePages([
    item('Row', { members: [member('cells', { type: 'readonly Cell<T>[]' })] }),
    item('Cell'),
  ]);

  assert.deepEqual(problems, []);
  assert.match(
    pages.get('types/row.md'),
    /readonly <a href="\/reference\/types\/cell\/">Cell<\/a>&#60;T&#62;/,
  );
});

test('a link in a comment leads to an export, its member or a part of the page', () => {
  const { pages, problems } = referencePages([
    item('Row', {
      comment: 'See {@link Cell}, {@link Cell.text | its text} and {@link id}.',
      members: [member('id')],
    }),
    item('Cell', { members: [member('text')] }),
  ]);

  assert.deepEqual(problems, []);
  assert.ok(
    pages
      .get('types/row.md')
      .includes(
        '[Cell](/reference/types/cell/), [its text](/reference/types/cell/#text) and [id](#id).',
      ),
  );
});

test('what has no comment, or a link to nothing, is a problem', () => {
  const { problems } = referencePages([
    item('Row', {
      comment: 'See {@link Gone} and {@link A#b}.',
      members: [member('id', { comment: '' })],
    }),
    item('Cell', { comment: '' }),
  ]);

  assert.deepEqual(problems, [
    'Row.id has no comment',
    'Cell has no comment',
    'Row: {@link Gone} leads to nothing',
    'Row: a {@link is not a name',
  ]);
});

test('HTML in a comment is text, and code stays as it is written', () => {
  const { pages } = referencePages([item('Row', { comment: 'A <b> and `<wj-grid>`.' })]);

  assert.ok(pages.get('types/row.md').includes('A &lt;b> and `<wj-grid>`.'));
});

test('the facts of a member are HTML, so that its quotes stay straight', () => {
  const { pages } = referencePages([
    item('Row', { members: [member('kind', { type: "'a' | 'b'" })] }),
  ]);

  assert.match(pages.get('types/row.md'), /\n\n<p><code>'a' &#124; 'b'<\/code><\/p>\n\n/);
});

test('a member says what it needs: required, a default or neither', () => {
  const inputs = [
    member('rows', { isRequired: true }),
    member('size', { defaultValue: '25' }),
    member('label', { defaultValue: 'undefined' }),
  ].map((input) => ({ ...input, role: 'input' }));
  const { pages } = referencePages([
    item('Grid', { group: 'components', selector: 'wj-grid', members: inputs }),
  ]);
  const page = pages.get('components/grid.md');

  assert.match(page, /### rows\n\n.* · required<\/p>\n/);
  assert.match(page, /### size\n\n.* · default <code>25<\/code><\/p>\n/);
  assert.match(page, /### label\n\n.* · optional<\/p>\n/);
});
