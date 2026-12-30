import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridApi, type WjGridColumn } from '@wojciechjablonski/grid-angular';
import { server, userEvent } from 'vitest/browser';
import { contrast } from './testing/contrast';
import { forceColors } from './testing/forced-colors';
import { active, chooserButton, press, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      style="height: 20rem; width: 40rem"
      [columns]="columns"
      [rows]="rows"
      (apiReady)="api = $event"
    />
  `,
})
class Host {
  api?: WjGridApi<Person>;
  readonly rows = people(3);
  readonly columns: WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'city', header: 'City', field: 'city', hideable: true },
  ];
}

/** What the browser paints behind the text: Canvas, unless the element takes its own colours. */
function colorBehindText({ forcedColorAdjust, backgroundColor }: CSSStyleDeclaration): string {
  return forcedColorAdjust === 'none' ? backgroundColor : 'Canvas';
}

// Only Chromium lets a test switch the forced colours on (`forceColors`).
const cannotForceColors = server.browser !== 'chromium';

describe.skipIf(cannotForceColors)(
  'WjGrid, the buttons of a dialog in forced colours (#743)',
  () => {
    async function openChooser(): Promise<void> {
      await forceColors();
      const fixture = TestBed.createComponent(Host);
      useGrid(fixture);
      await settle();
      fixture.componentInstance.api!.openColumnChooser();
      await settle();
    }

    it.each([
      { label: 'Done', disabled: null },
      { label: 'Reset columns', disabled: 'true' },
    ])('can be read with the focus: $label, disabled $disabled', async ({ label, disabled }) => {
      await openChooser();
      const button = chooserButton(label);
      expect(button.getAttribute('aria-disabled')).toBe(disabled);
      for (let tabs = 0; active() !== button && tabs < 5; tabs++) {
        await press('{Tab}');
      }

      expect(button.matches(':focus-visible')).toBe(true);
      const style = getComputedStyle(button);
      expect(contrast(style.color, colorBehindText(style))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(style.outlineColor, 'Canvas')).toBeGreaterThanOrEqual(3);
    });

    it('can be read at rest: the main one, which is filled (#859)', async () => {
      await openChooser();
      const button = chooserButton('Done');
      await userEvent.hover(chooserButton('Reset columns'));
      button.blur();

      const style = getComputedStyle(button);
      expect(contrast(style.backgroundColor, 'Canvas')).toBeGreaterThanOrEqual(3);
      expect(contrast(style.color, colorBehindText(style))).toBeGreaterThanOrEqual(4.5);
    });

    it('can be read under the mouse', async () => {
      await openChooser();
      const button = chooserButton('Done');
      await userEvent.hover(button);

      const style = getComputedStyle(button);
      expect(contrast(style.backgroundColor, 'Canvas')).toBeGreaterThanOrEqual(3);
      expect(contrast(style.color, colorBehindText(style))).toBeGreaterThanOrEqual(4.5);
    });

    it('can be read under the mouse when it is disabled', async () => {
      await openChooser();
      const button = chooserButton('Reset columns');
      expect(button.getAttribute('aria-disabled')).toBe('true');
      await userEvent.hover(button);

      const style = getComputedStyle(button);
      expect(contrast(style.color, colorBehindText(style))).toBeGreaterThanOrEqual(4.5);
    });
  },
);
