import { type HtmlCell, readTable, writeHtml, writeText } from './clipboard-table';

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
  const html = (...cells: HtmlCell[]): string => writeHtml([cells]);

  it('escapes the texts, keeps line breaks and marks the columns of text', () => {
    expect(html({ text: '<b>&"', kind: 'other' }, { text: 'a\r\nb', kind: 'text' })).toBe(
      '<table style="white-space:pre-wrap"><tbody><tr><td>&lt;b&gt;&amp;&quot;</td>' +
        `<td style="mso-number-format:'\\@'">a<br style="mso-data-placement:same-cell">b</td></tr></tbody></table>`,
    );
  });

  it.each(['=1+1', '@SUM(1)', '+1+1', '-1+1', '-A1', ' =1', '\uFF1D1+1', '-cmd|x'])(
    'marks a formula as text in any column: %j (#719)',
    (text) => {
      expect(html({ text, kind: 'other' })).toContain(
        `<td style="mso-number-format:'\\@'">${text}</td>`,
      );
    },
  );

  it.each(['-1', '+1', '-1.234,50', '-1\u00A0234,5', "-1'234.50", '-5%', '-€5.00', '-5,00\u00A0€'])(
    'leaves a number with a sign a number: %j (#719)',
    (text) => {
      expect(html({ text, kind: 'other' })).toContain(`<td>${text}</td>`);
    },
  );

  it.each([
    '\u200E-12.5',
    '\u061C-\u0661\u0662\u066B\u0665',
    '-1.234,50\u00A0kr.',
    '-CHF\u00A01,234.50',
    '-1,234.5 km/h',
    '-1.235E-3',
  ])('leaves a number a number in any language and format: %j (#719)', (text) => {
    expect(html({ text, kind: 'number' })).toContain(`<td>${text}</td>`);
  });

  it.each(['=A1', '@SUM', '-5 +HYPERLINK("x")', "-5 +cmd|'/c calc'!A0"])(
    'marks a formula in the format of a number as text: %j (#719)',
    (text) => {
      expect(html({ text, kind: 'number' })).toContain('mso-number-format');
    },
  );
});
