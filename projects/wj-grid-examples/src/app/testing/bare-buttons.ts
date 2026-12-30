/** What tells a button that has a look from the one of the browser. */
const LOOK = [
  'background-color',
  'border-top-color',
  'border-top-style',
  'border-top-width',
  'border-top-left-radius',
];

const lookOf = (button: HTMLButtonElement): string => {
  const style = getComputedStyle(button);
  return LOOK.map((property) => style.getPropertyValue(property)).join(' ');
};

/** The same button, as the browser draws it: out of every element that could give it a look. */
function lookOfTheBrowser({ type, disabled }: HTMLButtonElement): string {
  const plain = document.createElement('button');
  plain.type = type;
  plain.disabled = disabled;
  document.body.append(plain);
  const look = lookOf(plain);
  plain.remove();
  return look;
}

/** The buttons of an example that no style dresses, by their HTML (#861, D5). */
export const bareButtons = (example: HTMLElement): string[] =>
  [...example.querySelectorAll('button')]
    .filter((button) => lookOf(button) === lookOfTheBrowser(button))
    .map((button) => button.outerHTML);
