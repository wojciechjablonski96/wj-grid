/** Not the shorthand of the style, which some browsers leave empty. */
export function fontOf(style: CSSStyleDeclaration): string {
  const { fontStyle, fontWeight, fontSize, fontFamily } = style;
  return `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
}

/** How wide a text is in a font. Each text is measured once. */
export function textMeasure(font: string, document: Document): (text: string) => number {
  const context = document.createElement('canvas').getContext('2d');
  const widths = new Map<string, number>();
  if (context) {
    context.font = font;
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
