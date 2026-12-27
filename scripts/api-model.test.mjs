import assert from 'node:assert/strict';
import { test } from 'node:test';

import { commentText, readDefaults, readModel, valueType } from './api-model.mjs';

const token = (text) => ({ kind: 'Content', text });

const property = (name, type, docComment = '') => ({
  kind: 'Property',
  name,
  docComment,
  excerptTokens: [token(`readonly ${name}: `), token(type), token(';')],
  propertyTypeTokenRange: { startIndex: 1, endIndex: 2 },
});

const modelOf = (...members) => ({ members: [{ members }] });

test('a comment loses its frame and the notes for who works on the grid', () => {
  const comment = '/**\n * Sorts the rows (#283, D2).\n *\n * - one\n */\n';

  assert.equal(commentText(comment), 'Sorts the rows.\n\n- one');
});

test('the type of an input is what it holds, without what its transform accepts', () => {
  assert.equal(valueType('InputSignal<string>'), 'string');
  assert.equal(valueType('InputSignalWithTransform<boolean, unknown>'), 'boolean');
  assert.equal(
    valueType('InputSignal<(row: T, id: string) => void>'),
    '(row: T, id: string) => void',
  );
  assert.equal(valueType('ModelSignal<Record<string, number>>'), 'Record<string, number>');
});

test('a default is read from the source, a constant as its value', () => {
  const defaults = readDefaults([
    'export const SIZE = 25;',
    'const SIZE = 50;',
    'class Pager { readonly size = input(SIZE); readonly page = model<number>(0); x = signal(1); }',
  ]);

  assert.deepEqual(
    [...defaults.get('Pager')],
    [
      ['size', '25'],
      ['page', '0'],
    ],
  );
});

test('two constants of one name do not give a default by chance', () => {
  const pager = 'class Pager { size = input(SIZE); }';
  const sources = ['export const SIZE = 1;', 'export const SIZE = 2;', pager];

  assert.throws(() => readDefaults(sources), /SIZE/);
});

test('an interface has the members of the one it extends', () => {
  const base = {
    kind: 'Interface',
    name: 'Move',
    excerptTokens: [token('interface Move<T> ')],
    members: [property('rows', 'T[]')],
  };
  const receive = {
    kind: 'Interface',
    name: 'Receive',
    excerptTokens: [token('interface Receive<T> extends '), token('Move'), token('<T>')],
    extendsTokenRanges: [{ startIndex: 1, endIndex: 3 }],
    members: [property('from', 'string')],
  };

  const [item] = readModel(modelOf(receive, base), new Map());

  assert.equal(item.signature, 'interface Receive<T> extends Move<T>');
  assert.deepEqual(
    item.members.map(({ name }) => name),
    ['rows', 'from'],
  );
});

test('a component has its selector, and its inputs and outputs by the names of a template', () => {
  const declaration = {
    ...property('ɵcmp', ''),
    excerptTokens: [
      token(
        'static ɵcmp: i0.ɵɵComponentDeclaration<Pager, "wj-pager", never, ' +
          '{ "page": { "alias": "page"; "required": true; "isSignal": true; }; }, ' +
          '{ "page": "pageChange"; "left": "gone"; }, never, never, true, never>;',
      ),
    ],
  };
  const pager = {
    kind: 'Class',
    name: 'Pager',
    docComment: '/** Pages. */',
    excerptTokens: [token('export declare class Pager')],
    members: [
      declaration,
      property('page', 'import("@angular/core").ModelSignal<number>'),
      property('left', 'OutputEmitterRef<void>'),
      { ...property('inner', 'string'), isProtected: true },
      { ...property('ngOnInit', 'void'), kind: 'Method' },
    ],
  };

  const [item] = readModel(modelOf(pager), new Map());

  assert.equal(item.selector, 'wj-pager');
  assert.deepEqual(
    item.members.map(({ name, role, type, isRequired, isTwoWay }) => [
      name,
      role,
      type,
      isRequired,
      isTwoWay,
    ]),
    [
      ['page', 'input', 'number', true, true],
      ['gone', 'output', 'void', false, false],
    ],
  );
});
