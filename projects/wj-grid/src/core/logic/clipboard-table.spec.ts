import { readTable, writeHtml, writeText } from './clipboard-table';

describe('writeText (#277, D3)', () => {
  it('puts tabs between cells and line breaks between rows, none at the end', () => {
    expect(
      writeText([
        ['a', 'b'],
        ['', 'c'],
      ]),
    ).toBe('a\tb\r\n\tc');
  });

  it('ends an empty last cell with a break, or it would be lost', () => {
    expect(writeText([['a'], ['']])).toBe('a\r\n\r\n');
    expect(writeText([['']])).toBe('\r\n');
    expect(writeText([['', '']])).toBe('\t');
  });

  it('quotes only what would be read otherwise', () => {
    expect(writeText([['a\tb', 'c\nd', '"e"', 'f "g"']])).toBe('"a\tb"\t"c\nd"\t"""e"""\tf "g"');
  });
});

describe('readTable (#277, D6)', () => {
  it('gives back what writeText wrote', () => {
    const cells = [
      ['a\tb', 'c\r\nd', '"', ''],
      ['', '""', 'f "g"', ' h '],
    ];
    expect(readTable(writeText(cells))).toEqual(cells);
  });

  it.each(['a\tb\r\nc', 'a\tb\nc', 'a\tb\rc', 'a\tb\r\nc\r\n', 'a\tb\nc\n'])(
    'reads each kind of line break, and drops one at the end: %j',
    (text) => {
      expect(readTable(text)).toEqual([['a', 'b'], ['c']]);
    },
  );

  it.each([[['a'], ['']], [['']], [['', '']]])('gives back an empty last row: %j', (...rows) => {
    expect(readTable(writeText(rows))).toEqual(rows);
  });

  it('keeps an empty row before the last break', () => {
    expect(readTable('a\n\n')).toEqual([['a'], ['']]);
  });

  it.each([
    ['"a', [['"a']]],
    ['"a" b\tc', [['"a" b', 'c']]],
    ['"a\tb\nc', [['"a', 'b'], ['c']]],
    ['"a"\tb', [['"a"', 'b']]],
    ['5"\t6"', [['5"', '6"']]],
  ])('reads quotes that close nothing as text: %j', (text, cells) => {
    expect(readTable(text)).toEqual(cells);
  });

  it('reads many unclosed quotes in a time that grows with the text', () => {
    const start = performance.now();
    expect(readTable('"a\t'.repeat(50_000))[0]).toHaveLength(50_001);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('writeHtml (#277, D3)', () => {
  it('escapes the texts, keeps line breaks and marks the columns of text', () => {
    expect(writeHtml([['<b>&"', 'a\r\nb']], [false, true])).toBe(
      '<table style="white-space:pre-wrap"><tbody><tr><td>&lt;b&gt;&amp;&quot;</td>' +
        `<td style="mso-number-format:'\\@'">a<br style="mso-data-placement:same-cell">b</td></tr></tbody></table>`,
    );
  });

  it.each(['=1+1', '@SUM(1)', '+1+1', '-1+1', '-A1', ' =1', '\uFF1D1+1', '-cmd|x'])(
    'marks a formula as text in any column: %j (#719)',
    (text) => {
      expect(writeHtml([[text]], [false])).toContain(
        `<td style="mso-number-format:'\\@'">${text}</td>`,
      );
    },
  );

  it.each(['-1', '+1', '-1.234,50', '-1\u00A0234,5', "-1'234.50", '-5%', '-€5.00', '-5,00\u00A0€'])(
    'leaves a number with a sign a number: %j (#719)',
    (text) => {
      expect(writeHtml([[text]], [false])).toContain(`<td>${text}</td>`);
    },
  );
});
