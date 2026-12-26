import { parkWidgets, reparkWidgets, unparkWidgets, widgetsOf } from './grid-widgets';

function render(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

/** The `tabindex` attributes of the elements matching `selector`, `null` when absent. */
function tabIndexes(root: HTMLElement, selector: string): (string | null)[] {
  return Array.from(root.querySelectorAll(selector), (element) => element.getAttribute('tabindex'));
}

describe('grid widgets', () => {
  let root: HTMLElement;

  afterEach(() => root.remove());

  it('parks the widgets of cells and gives back their exact tabindex when unparked', () => {
    root = render(`
      <div data-wj-grid-cell tabindex="0">
        <button id="a">A</button>
        <a href="#" id="b" tabindex="2">B</a>
        <span id="c">text</span>
      </div>`);
    const cell = root.querySelector<HTMLElement>('[data-wj-grid-cell]')!;

    parkWidgets(root, root);
    expect(tabIndexes(root, '#a, #b')).toEqual(['-1', '-1']);
    expect(root.querySelector('#c')?.hasAttribute('tabindex')).toBe(false);

    unparkWidgets(cell);
    expect(tabIndexes(root, '#a, #b')).toEqual([null, '2']);

    reparkWidgets(cell);
    expect(tabIndexes(root, '#a, #b')).toEqual(['-1', '-1']);
  });

  it('never parks a cell itself, nor anything outside a cell', () => {
    root = render(`
      <button id="outside">Outside</button>
      <div data-wj-grid-cell tabindex="0"><button>In</button></div>`);

    parkWidgets(root, root);

    expect(tabIndexes(root, '[data-wj-grid-cell]')).toEqual(['0']);
    expect(root.querySelector('#outside')?.hasAttribute('tabindex')).toBe(false);
  });

  it('parks the root itself when it is a widget in a cell, as an added node can be (#267)', () => {
    root = render(`<div data-wj-grid-cell><button tabindex="4">A</button></div>`);
    const button = root.querySelector('button')!;

    parkWidgets(button, document.body);

    expect(tabIndexes(root, 'button')).toEqual(['-1']);
    expect(widgetsOf(root.querySelector<HTMLElement>('[data-wj-grid-cell]')!)).toEqual([button]);
  });

  it('leaves the root alone when it is the cell itself (#267)', () => {
    root = render(`<div data-wj-grid-cell tabindex="0"><button>A</button></div>`);
    const cell = root.querySelector<HTMLElement>('[data-wj-grid-cell]')!;

    parkWidgets(cell, document.body);

    expect(cell.getAttribute('tabindex')).toBe('0');
    expect(cell.hasAttribute('data-wj-grid-tabindex')).toBe(false);
    expect(tabIndexes(root, 'button')).toEqual(['-1']);
  });

  it('does not park a parked root again, so its original tabindex is kept (#267)', () => {
    root = render(`<div data-wj-grid-cell><button tabindex="4">A</button></div>`);
    const button = root.querySelector('button')!;

    parkWidgets(button, document.body);
    parkWidgets(button, document.body);

    expect(button.getAttribute('data-wj-grid-tabindex')).toBe('4');
  });

  it('does not park an already parked widget again, so its original tabindex is kept', () => {
    root = render(`<div data-wj-grid-cell><button tabindex="3">A</button></div>`);
    const cell = root.querySelector<HTMLElement>('[data-wj-grid-cell]')!;
    parkWidgets(root, root);
    unparkWidgets(cell);

    parkWidgets(root, root);

    expect(tabIndexes(root, 'button')).toEqual(['3']);
  });

  it('cycles only through widgets that can take focus by Tab', () => {
    root = render(`
      <div data-wj-grid-cell>
        <button id="ok">OK</button>
        <button id="off" tabindex="-1">Off</button>
        <button id="disabled" disabled>Disabled</button>
        <button id="hidden" hidden>Hidden</button>
        <input id="field" />
      </div>`);
    const cell = root.querySelector<HTMLElement>('[data-wj-grid-cell]')!;
    parkWidgets(root, root);

    expect(widgetsOf(cell).map((widget) => widget.id)).toEqual(['ok', 'field']);
  });
});
