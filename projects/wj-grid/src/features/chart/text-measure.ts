/** How wide a text is in the font of an element. Each text is measured once. */
export function textMeasure(
  { fontStyle, fontWeight, fontSize, fontFamily }: CSSStyleDeclaration,
  document: Document,
): (text: string) => number {
  const context = document.createElement('canvas').getContext('2d');
  const widths = new Map<string, number>();
  if (context) {
    // Not the shorthand of the style, which some browsers leave empty.
    context.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
  }
  return (text) => {
    const known = widths.get(text);
    if (known !== undefined) {
      return known;
    }
    const width = context?.measureText(text).width ?? 0;
    widths.set(text, width);
    return width;
  };
}
