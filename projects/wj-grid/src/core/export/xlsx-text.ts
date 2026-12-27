/** The most characters of a cell. */
const LONGEST_TEXT = 32_767;

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};
/** What XML cannot hold: control characters but tab and line breaks, half pairs, two non-characters. */
const REFUSED = /[^\P{Cc}\t\n\r\u0080-\u009F]|[\p{Cs}\uFFFE\uFFFF]/gu;
/** Excel reads `_x0041_` as "A". */
const CODE = /_(?=x[\dA-F]{4}_)/gi;

export function escapedXml(text: string): string {
  return text.replace(/[&<>"]/g, (character) => ESCAPES[character]);
}

/** A text as Excel keeps it in a cell (#290, D11). */
export function cellText(text: string): string {
  const kept = text.slice(0, LONGEST_TEXT).replace(REFUSED, '');
  return escapedXml(kept.replace(/\r\n?/g, '\n').replace(CODE, '_x005F_'));
}
