import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { reportProblems } from './api-report.mjs';

const REPORT = new URL('../projects/wj-grid/etc/wj-grid.api.md', import.meta.url);

test('the public API has only what is for apps, with a comment', () => {
  assert.deepEqual(reportProblems(readFileSync(REPORT, 'utf8')), []);
});

test('a protected member is a problem, with or without a comment', () => {
  const report = `// @public
export class Pager {
    // (undocumented)
    protected readonly atFirst: Signal<boolean>;
    protected show(index: number): void;
    readonly size: InputSignal<number>;
}`;

  assert.deepEqual(reportProblems(report), [
    'atFirst is protected: write @internal in its comment',
    'show is protected: write @internal in its comment',
  ]);
});

test('an export or a member without a comment is a problem', () => {
  const report = `// @public (undocumented)
export interface Row {
    // (undocumented)
    readonly id: string;
    // Warning: (ae-something) in another line
    //
    // (undocumented)
    cells(): void;
}

// @public (undocumented)
export type Key = string;`;

  assert.deepEqual(
    reportProblems(report).map((problem) => problem.split(' ')[0]),
    ['Row', 'id', 'cells', 'Key'],
  );
});

test('what Angular writes in a class needs no comment', () => {
  const report = `// @public
export class Pager {
    // (undocumented)
    static ɵcmp: i0.ɵɵComponentDeclaration<Pager, "wj-pager">;
    // (undocumented)
    static ɵfac: i0.ɵɵFactoryDeclaration<Pager, never>;
}`;

  assert.deepEqual(reportProblems(report), []);
});

test('an input or an output that is missing in the types is a problem', () => {
  const report = `// @public
export class Pager {
    readonly pageIndex: ModelSignal<number>;
    // (undocumented)
    static ɵcmp: i0.ɵɵComponentDeclaration<Pager, "wj-pager", never, {
        "pageIndex": {
            "alias": "pageIndex";
            "required": false;
        };
        "size": {
            "alias": "size";
            "required": false;
        };
    }, {
        "pageIndex": "pageIndexChange";
        "left": "pager-left";
    }, never, never, true, never>;
}`;

  assert.deepEqual(reportProblems(report), [
    'Pager.size is for templates, but not in the types',
    'Pager.left is for templates, but not in the types',
  ]);
});
