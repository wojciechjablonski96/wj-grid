import type {
  WjGridEditorBase,
  WjGridEditorOption,
  WjGridEditorOptionsLoad,
} from '../model/wj-grid-editor-base';

/** The editor that is a list of options, or the function that finds them. */
interface OptionsEditor {
  readonly options: readonly WjGridEditorOption[] | WjGridEditorOptionsLoad;
  readonly searchable?: boolean;
}

/**
 * Whether the user picks the value from a list. Any other editor that is not a name is a control of
 * the app, an object or a function as its framework writes it (#797).
 */
export function hasOptions(editor: WjGridEditorBase<object> | undefined): editor is OptionsEditor {
  if (typeof editor !== 'object' || !('options' in editor)) {
    return false;
  }
  return Array.isArray(editor.options) || typeof editor.options === 'function';
}
