import type { WjGridEditorBase, WjGridEditorOption } from '../model/wj-grid-editor-base';

/** The editor that is a list of options. */
interface OptionsEditor {
  readonly options: readonly WjGridEditorOption[];
  readonly searchable?: boolean;
}

/**
 * Whether the user picks the value from a list. Any other editor that is not a name is a control of
 * the app, an object or a function as its framework writes it (#797).
 */
export function hasOptions(editor: WjGridEditorBase<object> | undefined): editor is OptionsEditor {
  return typeof editor === 'object' && 'options' in editor && Array.isArray(editor.options);
}
