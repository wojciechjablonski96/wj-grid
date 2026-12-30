/** The contrast of two colours of the page, as WCAG 2.2 counts it: from 1 to 21. */
export function contrast(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

function luminance(color: string): number {
  const [red, green, blue] = channels(color).map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The colour that shows where these lie on each other, from the lowest, which is opaque, up. */
export function layered(...colors: readonly string[]): string {
  const [red, green, blue] = paint(colors);
  return `rgb(${red}, ${green}, ${blue})`;
}

/** What shows behind the text of an element: its background on those of all that is around it. */
export function behind(element: Element): string {
  const colors: string[] = [];
  for (let at: Element | null = element; at; at = at.parentElement) {
    colors.unshift(getComputedStyle(at).backgroundColor);
  }
  return layered('white', ...colors);
}

/** Red, green and blue as the browser paints them, whatever the colour is written in. */
function channels(color: string): number[] {
  return paint([color]).slice(0, 3);
}

function paint(colors: readonly string[]): number[] {
  const canvas = document.createElement('canvas').getContext('2d')!;
  for (const color of colors) {
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
  }
  return [...canvas.getImageData(0, 0, 1, 1).data];
}
