import { EN_COMPANION_TEXTS, IT_COMPANION_TEXTS } from './companion-texts';
import { EN_GROUPING_TEXTS, IT_GROUPING_TEXTS } from './grouping-texts';
import { EN_DETAIL_TEXTS, IT_DETAIL_TEXTS } from './detail-texts';
import { EN_EDITOR_TEXTS, IT_EDITOR_TEXTS } from './editor-texts';
import { EN_MOVING_TEXTS, IT_MOVING_TEXTS } from './moving-texts';
import { EN_TREE_TEXTS, IT_TREE_TEXTS } from './tree-texts';
import type { WjGridColumnType } from '../model/wj-grid-column-base';
import type { WjGridFilterOperator } from '../model/wj-grid-filter';
import type { WjGridSparklineSummary } from '../model/wj-grid-sparkline';
import { EN_NUMBER, EN_PLURAL, IT_NUMBER, IT_PLURAL } from './locale-formats';
import { EN_FILTER_TEXTS, IT_FILTER_TEXTS } from './filter-texts';
import { EN_FIND_TEXTS, IT_FIND_TEXTS } from './find-texts';
import { EN_NOTE_TEXTS, IT_NOTE_TEXTS } from './note-texts';
import { EN_SELECTION_TEXTS, IT_SELECTION_TEXTS } from './selection-texts';
import { EN_SPARKLINE_TEXTS, IT_SPARKLINE_TEXTS } from './sparkline-texts';

/** One key of the sort as the announcement names it. */
export interface WjGridSortedKey {
  /** The column's header. */
  readonly header: string;
  /** The direction, already `sortAscending` or `sortDescending`. */
  readonly direction: string;
}

/**
 * Every word the grid shows or announces, one key each. A key is a string, or a function when it
 * needs parameters; a plural is written inside the function with `Intl.PluralRules` on the set's
 * locale, falling back to the `other` form (Italian, for one, also has `many`).
 *
 * Each phase of the grid adds the keys it needs, with their texts in every set below.
 */
export interface WjGridTexts {
  /** A `boolean` column's `true`. */
  readonly yes: string;
  /** A `boolean` column's `false`. */
  readonly no: string;
  /** The name of the cell shown in place of the cards while the rows load (#328). */
  readonly rowsLoading: string;
  /** The name of the cell shown in place of the cards when there are no rows. */
  readonly noRows: string;
  /** The name of that cell when the filters leave no row (#272). */
  readonly noMatchingRows: string;
  /**
   * The name of the cell shown in place of the cards when the load failed. Also announced, and shown
   * below the rows, when a server does not answer (#283).
   */
  readonly rowsFailed: string;
  /** The button that asks a server again after a failure (#283). */
  readonly retry: string;
  /** Below the rows of a server while the next ones are on their way (#283). */
  readonly moreRowsLoading: string;
  /** There when they did not come; announced too. */
  readonly moreRowsFailed: string;
  /** Announced to who reads the last rows when more came; `total` is `null` when not known. */
  readonly rowsLoaded: (count: number, total: number | null) => string;
  /** Ascending, a lowercase fragment for `sortedBy`, `sortKey` and `sortOption`. */
  readonly sortAscending: string;
  /** Descending, a lowercase fragment for `sortedBy`, `sortKey` and `sortOption`. */
  readonly sortDescending: string;
  /** Announced after a sort from the header: every key, primary first. */
  readonly sortedBy: (keys: readonly WjGridSortedKey[]) => string;
  /** Announced when a sort from the header removed the last key. */
  readonly notSorted: string;
  /** The description of every sortable header: how to sort by keyboard. */
  readonly sortHint: string;
  /** The description of a secondary sort key's header: its position (2 or more) and direction. */
  readonly sortKey: (position: number, direction: string) => string;
  /** The description of every resizable header: how to resize by keyboard. */
  readonly resizeHint: string;
  /** Announced when resize mode starts: the header and the keys of the mode. */
  readonly resizeStarted: (header: string) => string;
  /**
   * Announced after a width step: the header and the share of the grid's visible width the
   * column takes, as a number (0.31 for 31%; it can exceed 1 on a narrow grid).
   */
  readonly columnWidth: (header: string, share: number) => string;
  /** Announced when a resize reaches the column's minimum width. */
  readonly widthMinimum: (header: string) => string;
  /** Announced when a resize reaches the column's maximum width. */
  readonly widthMaximum: (header: string) => string;
  /** Announced when a resize changed the width: the header and its share, as `columnWidth`. */
  readonly widthSet: (header: string, share: number) => string;
  /** Announced when a resize is cancelled: the header and the share it is back to. */
  readonly widthCancelled: (header: string, share: number) => string;
  /** Announced when a column's width is reset to its declared width. */
  readonly widthReset: (header: string) => string;
  /** Announced after a fit (End, or a double-click on the handle): the header and its share. */
  readonly widthFitted: (header: string, share: number) => string;
  /** Announced after Reset all widths in the header menu. */
  readonly widthsReset: string;
  /** The accessible name of a header's menu: the header and the word for the menu. */
  readonly menuLabel: (header: string) => string;
  /** The accessible name of the menu of a data cell (#278). */
  readonly cellMenuLabel: string;
  /** Edits the cell of that menu (#279). */
  readonly editCell: string;
  /** What a cell that is edited cannot take; shown under the field and announced. */
  readonly notANumber: string;
  /** The same, in a `date` column. */
  readonly notADate: string;
  /** The column's `parse` could not read it. */
  readonly notReadable: string;
  /** How many options a search in the list of a cell found (#786). */
  readonly optionsFound: (count: number) => string;
  /** That list has no option, or a search found none. */
  readonly noOptions: string;
  /** What the user typed there is no option. */
  readonly notAnOption: string;
  /** The options that a function of the app finds are on their way. */
  readonly optionsLoading: string;
  /** They could not be loaded; `retry` is on the button beside it. */
  readonly optionsFailed: string;
  /** An editing ended without its value. */
  readonly cellNotChanged: (reason: string | null) => string;
  /** A cell the user changed has an error (#280); `cell` is its column and row. */
  readonly cellNotValid: (cell: string, message: string) => string;
  /** The same for several cells at once: how many have an error. */
  readonly cellsNotValid: (count: number) => string;
  /** An editing ended, and the cell does not show its value yet. */
  readonly cellChanged: string;
  /** The note of a cell (#892), in a card and to assistive technology: "Note: check with them". */
  readonly cellNote: (note: string) => string;
  /** The mark of a row header with a note, whose name is read at each row. */
  readonly cellHasNote: string;
  /** The menu item for a cell without a note. */
  readonly addNote: string;
  /** The menu item for a note that can be changed. */
  readonly editNote: string;
  /** The menu item for a note that can only be read. */
  readonly showNote: string;
  /** The menu item, and the button of the dialog, that delete a note. */
  readonly deleteNote: string;
  /** The key that opens a note, as the hint of those items: "Shift+F2". */
  readonly noteKey: string;
  /** The label of the field of a note. */
  readonly noteLabel: string;
  /** The button that saves a note; the one beside it is `filterCancel`. */
  readonly noteSave: string;
  /** The button of a note that can only be read. */
  readonly noteClose: string;
  /** In the dialog of a note, after the first Escape on a text that is not saved. */
  readonly noteNotSaved: string;
  /** Announced when a note was written or deleted: the app has still to show it. */
  readonly noteSent: string;
  /**
   * A series of numbers in words (#890): "12 values: first 3, last 18, lowest 2, highest 20".
   * Never asked for a series without a number, nor for one of a single place, which is its number.
   */
  readonly sparkline: (series: WjGridSparklineSummary) => string;
  /** Items of that menu, on the marked cells. */
  readonly copyCells: string;
  /** The item that pastes from the first marked cell. */
  readonly pasteCells: string;
  /** The item that copies the first marked row to those under it. */
  readonly fillDown: string;
  /** Marks from the cell that was active up to the one the menu is on. */
  readonly markUpToHere: string;
  /** The browser refused a copy. */
  readonly notCopied: string;
  /** The browser or the user refused a paste, or the cells changed meanwhile. */
  readonly nothingPasted: string;
  /** The description of every header with a menu: the keys that open it. */
  readonly menuHint: string;
  /** The accessible name of a group cell's menu (#449). */
  readonly groupMenuLabel: (header: string) => string;
  /** What a group cell with a menu is described by: the keys that open it (#449). */
  readonly groupMenuHint: string;
  /** The menu item that starts resize mode on the column. */
  readonly menuResize: string;
  /** The menu item that fits the column to its content. */
  readonly menuFit: string;
  /** The menu item that resets the column to its declared width. */
  readonly menuResetWidth: string;
  /** A group cell's reset of its fragment's widths (#449). */
  readonly menuResetWidths: string;
  /** The menu item that resets every resizable column to its declared width. */
  readonly menuResetAllWidths: string;
  /** The menu item, a radio, that sorts by the column ascending. */
  readonly menuSortAscending: string;
  /** The menu item, a radio, that sorts by the column descending. */
  readonly menuSortDescending: string;
  /** The menu item that appends the column to the sort, ascending. */
  readonly menuAddToSort: string;
  /** The menu item that removes the column from the sort. */
  readonly menuRemoveFromSort: string;
  /** The menu item that starts move mode. */
  readonly menuMove: string;
  /** Announced when move mode starts, with the column's position among the shown columns. */
  readonly moveStarted: (header: string, position: number, count: number) => string;
  /** Announced after each step in move mode, and again at the first or last position. */
  readonly columnPosition: (header: string, position: number, count: number) => string;
  /** Announced when move mode ends with the column at a new position. */
  readonly columnMoved: (header: string, position: number, count: number) => string;
  /** Announced when move mode is cancelled. */
  readonly moveCancelled: (header: string, position: number, count: number) => string;
  /**
   * Added to the position announced when a kept group stops a move, and the description of a
   * chooser move button it disables (#447).
   */
  readonly keptInGroup: (group: string) => string;
  /** The menu item that starts move mode on the column's group (#447). */
  readonly menuMoveGroup: (group: string) => string;
  /**
   * Announced when move mode starts on a group of columns, with the place of those shown: `span`
   * columns from `position`, of `count` shown (#447).
   */
  readonly groupMoveStarted: (
    group: string,
    span: number,
    position: number,
    count: number,
  ) => string;
  /** Announced after each step of a group of columns in move mode, and again at a limit (#447). */
  readonly groupPosition: (group: string, span: number, position: number, count: number) => string;
  /** Announced when move mode ends with the group of columns at a new place (#447). */
  readonly groupMoved: (group: string, span: number, position: number, count: number) => string;
  /** Announced when move mode on a group of columns is cancelled (#447). */
  readonly groupMoveCancelled: (
    group: string,
    span: number,
    position: number,
    count: number,
  ) => string;
  /** The menu item that hides the column. */
  readonly menuHide: string;
  /** The group cell's menu item that hides every column of the group the user can hide (#450). */
  readonly menuHideGroup: (group: string) => string;
  /** The menu item that opens the column chooser. */
  readonly menuColumns: string;
  /** The menu item, a radio, that pins the column to the left edge. */
  readonly menuPinLeft: string;
  /** The menu item, a radio, that pins the column to the right edge. */
  readonly menuPinRight: string;
  /** The menu item that unpins the column. */
  readonly menuUnpin: string;
  /** The hint under a pin item that would leave the unpinned columns too little room. */
  readonly pinNoSpace: string;
  /** The hint under the checked pin item while its side is paused on a narrow grid. */
  readonly pinPaused: string;
  /** Announced after the user pinned a column to the left edge. */
  readonly columnPinnedLeft: (header: string) => string;
  /** Announced after the user pinned a column to the right edge. */
  readonly columnPinnedRight: (header: string) => string;
  /** Announced after the user unpinned a column. */
  readonly columnUnpinned: (header: string) => string;
  /** Announced after the user pinned a group of columns to the left edge (#449). */
  readonly groupPinnedLeft: (header: string) => string;
  /** Announced after the user pinned a group of columns to the right edge (#449). */
  readonly groupPinnedRight: (header: string) => string;
  /** Announced after the user unpinned a group of columns (#449). */
  readonly groupUnpinned: (header: string) => string;
  /** Announced after the user hid a column. */
  readonly columnHidden: (header: string) => string;
  /** Announced after the user showed a column in the column chooser. */
  readonly columnShown: (header: string) => string;
  /** Announced after the user hid the columns of a group (#450). */
  readonly groupHidden: (header: string) => string;
  /** Announced after the user showed the columns of a group in the column chooser (#450). */
  readonly groupShown: (header: string) => string;
  /**
   * Announced after the chooser showed a column by opening its group (#450, D5). Groups in each
   * other may open together: `group` names all of them and `count` is how many they are (#888).
   */
  readonly chooserShownOpening: (column: string, group: string, count?: number) => string;
  /** The same for a column shown by closing its group (#450, D5). */
  readonly chooserShownClosing: (column: string, group: string, count?: number) => string;
  /** Announced after Reset columns in the column chooser. */
  readonly columnsReset: string;
  /** Announced after the user opened a group of columns: its header, how many of them show. */
  readonly groupExpanded: (header: string, shownCount: number) => string;
  /** Announced after the user closed a group of columns: its header, how many of them show. */
  readonly groupCollapsed: (header: string, shownCount: number) => string;
  /** The title of the column chooser. */
  readonly chooserTitle: string;
  /** The button that moves a column one place up the chooser's list. */
  readonly chooserMoveUp: (header: string) => string;
  /** The button that moves a column one place down the chooser's list. */
  readonly chooserMoveDown: (header: string) => string;
  /** Announced after a move in the chooser: the column and its place in the list. */
  readonly chooserPosition: (header: string, position: number, count: number) => string;
  /** The reason next to a column the user cannot hide. */
  readonly chooserCannotHide: string;
  /** The reason next to a column hidden because the grid is too narrow for it. */
  readonly chooserHiddenForSpace: string;
  /** The reason next to a column hidden because its group is open or closed. */
  readonly chooserHiddenByCollapse: string;
  /** The text next to a column pinned to the left edge. */
  readonly chooserPinnedLeft: string;
  /** The text next to a column pinned to the right edge. */
  readonly chooserPinnedRight: string;
  /** The chooser's button that puts back the declared order and visibility. */
  readonly chooserReset: string;
  /** The button that closes the chooser. */
  readonly chooserDone: string;
  /** The label of the sort control of the cards (#606). */
  readonly sortBy: string;
  /** An option of the sort control; `direction` is `sortAscending` or `sortDescending`. */
  readonly sortOption: (header: string, direction: string) => string;
  /** The label of the control that groups the rows of the cards (#285). */
  readonly groupBy: string;
  /** Said when the rows are no longer in groups; the control's option for it too. */
  readonly notGrouped: string;
  /** Announced when the user groups the rows: the headers of the columns, the outermost first. */
  readonly rowsGroupedBy: (headers: readonly string[]) => string;
  /** The menu item that puts the rows of the same value in a group. */
  readonly menuGroupBy: (header: string) => string;
  /** The menu item that no longer groups by one column. */
  readonly menuStopGroupingBy: (header: string) => string;
  /** The menu item that no longer groups at all. */
  readonly menuStopGrouping: string;
  /** What the group of the rows without a value is called. */
  readonly rowGroupBlank: string;
  /** What a group row shows: the value its rows share and how many they are, "Ward 3 (12)". */
  readonly rowGroupLabel: (value: string, count: number) => string;
  /** Announced after the user opened a group of rows. */
  readonly rowGroupOpened: (value: string, count: number) => string;
  /** The label of the row with the totals of a group of rows, under them. */
  readonly rowGroupFooter: (value: string) => string;
  /** The row for the rest of a group whose content a server has, when nobody knows how much. */
  readonly showMoreOfGroup: string;
  /** There while the next groups of a server are on their way (#785). */
  readonly moreGroupsLoading: string;
  /** There when they did not come; announced too. */
  readonly moreGroupsFailed: string;
  /** Announced to who asked for more groups when they came; `total` is `null` when not known. */
  readonly groupsLoaded: (count: number, total: number | null) => string;
  /** Announced after the user closed a group of rows. */
  readonly rowGroupClosed: (value: string) => string;
  /** The name of the checkbox of a group row. */
  readonly selectRowGroup: (value: string) => string;
  /**
   * Why a group cannot be selected: the tooltip of its checkbox, announced when it is pressed. A
   * server has rows of it that are not here (#785).
   */
  readonly rowGroupNotLoaded: string;
  /** The name of the button that opens a row of a tree (#286); `name` may be empty. */
  readonly rowTreeOpen: (name: string) => string;
  /** The name of the button that closes it. */
  readonly rowTreeClose: (name: string) => string;
  /** Announced after the user opened a row, with how many rows show directly under it. */
  readonly rowTreeOpened: (name: string, count: number) => string;
  /** Announced after the user closed a row. */
  readonly rowTreeClosed: (name: string) => string;
  /** Said of a row that is there only for the ones under it, as the filters leave it out. */
  readonly rowTreeNoMatch: string;
  /** The name of the button of a row that is open for a filter, and has rows to load. */
  readonly rowTreeLoad: (name: string) => string;
  /** Said of a row while the rows under it load, and announced when that takes long. */
  readonly rowTreeLoading: (name: string) => string;
  /** Said of a row whose load failed, announced, and in its tooltip. */
  readonly rowTreeFailed: (name: string) => string;
  /** Announced after a load that brought no row. */
  readonly rowTreeEmpty: (name: string) => string;
  /** Announced after a load that brought `count` rows, none of which passes the filters. */
  readonly rowTreeNoneMatch: (name: string, count: number) => string;
  /**
   * Why a row that is there only for the ones under it cannot select them: the tooltip of its
   * checkbox, announced when it is pressed. A server has some that are not here (#885).
   */
  readonly rowTreeNotLoaded: string;
  /** Names the detail of a row, and the button that opens it (#287). */
  readonly rowDetail: (name: string) => string;
  /** Announced after the user opened it. */
  readonly rowDetailOpened: (name: string) => string;
  /** Announced after the user closed it. */
  readonly rowDetailClosed: (name: string) => string;
  /** The menu item that starts moving a row (#289). */
  readonly menuMoveRow: string;
  /** The name of the handle of a row; `name` may be empty. */
  readonly rowHandle: (name: string) => string;
  /** What several rows that move together are called, "3 rows". */
  readonly rowsToMove: (count: number) => string;
  /**
   * Announced when the user starts moving rows: what they are called, the position they are at, and
   * of how many; `null` when a server does not tell. In groups they are those of the `group`, whose
   * label follows; else it is `null`.
   */
  readonly rowMoveStarted: (
    name: string,
    position: number,
    total: number | null,
    group: string | null,
  ) => string;
  /** Announced at each step. */
  readonly rowPosition: (position: number, total: number | null, group: string | null) => string;
  /** Announced once the app moved them. */
  readonly rowsMoved: (name: string) => string;
  /** Announced when the user gave up. */
  readonly rowMoveCancelled: (name: string) => string;
  /** Why rows cannot move now: announced, and under the menu item. */
  readonly rowMoveOrdered: string;
  /** The menu item that gives a row to another grid, by its `rowExchange` label. */
  readonly menuMoveRowTo: (label: string) => string;
  /** Announced once the app took the rows out, for that grid. */
  readonly rowsMovedTo: (name: string, label: string) => string;
  /** The menu item that opens the filter dialog of a column (#273). */
  readonly menuFilter: string;
  /** The menu item, and the dialog's button, that remove a column's filter. */
  readonly menuRemoveFilter: string;
  /** The menu item that removes the filters of every column. */
  readonly menuClearFilters: string;
  /** An operator as the dialog offers it; dates may have words of their own ("before"). */
  readonly filterOperator: (operator: WjGridFilterOperator, type: WjGridColumnType) => string;
  /**
   * A condition in words, a fragment for the sentences below: "contains “ann”", "from 16 to 20".
   * `value` and `to` are already formatted, and empty when the operator takes none.
   */
  readonly filterCondition: (
    operator: WjGridFilterOperator,
    type: WjGridColumnType,
    value: string,
    to: string,
  ) => string;
  /** Two or more conditions in words, all required or any. */
  readonly filterJoined: (conditions: readonly string[], join: 'and' | 'or') => string;
  /** A set of values in words: "3 values", "no value chosen". */
  readonly filterValues: (count: number) => string;
  /** Conditions and a set of values, both required: "starts with “A”, and 2 values". */
  readonly filterBoth: (conditions: string, values: string) => string;
  /** The description of a filtered column: "Filtered: contains “ann”". */
  readonly filtered: (filter: string) => string;
  /** The description of cards that are filtered; each filter is a `filterSet`. */
  readonly filteredBy: (filters: readonly string[]) => string;
  /** A column's filter in words, announced once applied. */
  readonly filterSet: (header: string, filter: string) => string;
  /** Announced when a column's filter is removed. */
  readonly filterRemoved: (header: string) => string;
  /** Announced when every filter is removed. */
  readonly filtersRemoved: string;
  /**
   * How many rows are left, announced after each of these: "12 of 200 rows", "200 rows".
   * Also, with the two equal, the rows of a value in the dialog.
   */
  readonly filteredRows: (count: number, total: number) => string;
  /** The title of the filter dialog. */
  readonly filterTitle: (header: string) => string;
  /**
   * The name of a field of the filter row, "Filter Name, contains", and of a cell with a filter,
   * "Filter Name, contains “ann”": `operator` is then the whole filter in words.
   */
  readonly filterRowField: (header: string, operator: string) => string;
  /** The name of the cell of a column that does not filter. */
  readonly filterNone: (header: string) => string;
  /** Read out on a cell of the filter row: how to go in and out of its control. */
  readonly filterRowHint: string;
  /** The first choice of a boolean column in the filter row: no filter. */
  readonly filterAll: string;
  /** The label of the quick filter's field. */
  readonly quickFilter: string;
  /** The button that empties the quick filter. */
  readonly quickFilterClear: string;
  /** Announced when the quick filter is emptied, before the number of rows. */
  readonly quickFilterRemoved: string;
  /** The label of the field of `wj-grid-find` (#882). */
  readonly find: string;
  /** The button that empties it. */
  readonly findClear: string;
  /** The button that goes back to the match before the current one. */
  readonly findPrevious: string;
  /** The button that goes to the match after the current one. */
  readonly findNext: string;
  /** How many cells have the text: "12 matches", "No matches"; also announced. */
  readonly findCount: (count: number) => string;
  /** Instead of `findCount` once the user went to a match, 1-based: "3 of 12". */
  readonly findPlace: (place: number, count: number) => string;
  /**
   * Either of them when some rows are not here, on a server or under a row of a tree still to load:
   * "3 of 12 in the loaded rows".
   */
  readonly findInLoadedRows: (text: string) => string;
  /** Announced when the column filters are removed and the filter across columns stays. */
  readonly columnFiltersRemoved: string;
  /** The name of the filter across columns, of the button that opens it and of its dialog. */
  readonly combinedFilterTitle: string;
  /** The button that removes the filter across columns. */
  readonly combinedFilterRemove: string;
  /** Announced when the filter across columns is applied, before the number of rows. */
  readonly combinedFilterSet: string;
  /** Announced when nothing of the filter across columns takes effect any more. */
  readonly combinedFilterRemoved: string;
  /** How many conditions of the filter across columns do nothing; `count` is at least 1. */
  readonly combinedFilterWithoutEffect: (count: number) => string;
  /** Next to a condition of the dialog that does nothing. */
  readonly combinedFilterNoEffect: string;
  /** A group inside the filter, in words: "all of (…; …)", with the join before the parts. */
  readonly combinedFilterGroup: (parts: readonly string[], join: 'and' | 'or') => string;
  /** The name of a group; `position` is its place, such as "2" or "2.1". */
  readonly combinedFilterGroupName: (position: string) => string;
  /** The accessible name of a control of the condition at `position`. */
  readonly combinedFilterField: (
    position: string,
    field: 'column' | 'operator' | 'value' | 'from' | 'to',
  ) => string;
  /** The accessible name of the choice between all and any in a group. */
  readonly combinedFilterGroupJoin: (position: string) => string;
  /** The first choice in the list of columns of a new condition. */
  readonly combinedFilterNoColumn: string;
  /** The button that adds a group. */
  readonly combinedFilterAddGroup: string;
  /** The accessible name of a button that adds to a group; it holds the words on the button. */
  readonly combinedFilterAddTo: (kind: 'condition' | 'group', position: string) => string;
  /** The accessible name of the button that removes the condition at `position`. */
  readonly combinedFilterRemoveItem: (position: string) => string;
  /** The accessible name of the button that removes the group at `position`. */
  readonly combinedFilterRemoveGroup: (position: string) => string;
  /** The label of the choice among `filterByCondition`, `filterByValue` and `filterByBoth`. */
  readonly filterKind: string;
  /** The choice of one or more conditions; also names them. */
  readonly filterByCondition: string;
  /** The choice among the values of the column; also names them. */
  readonly filterByValue: string;
  /** The choice of conditions and values together. */
  readonly filterByBoth: string;
  /** The search among the values of the column. */
  readonly filterSearch: string;
  /** The box that checks or unchecks every value the search finds. */
  readonly filterSelectAll: string;
  /** The button, while searching, that checks the values found and no other. */
  readonly filterOnlyThese: string;
  /** The name of the blank value in the list. */
  readonly filterBlank: string;
  /** Read out while searching, and shown when nothing is found. */
  readonly filterValuesFound: (count: number) => string;
  /** Shown when the list is cut: the search reaches the other values. */
  readonly filterValuesShown: (shown: number, total: number) => string;
  /** The message when Apply finds no value checked. */
  readonly filterNoValue: string;
  /** The accessible name of a field of the dialog; `position` is its condition's, from 1. */
  readonly filterField: (position: number, field: 'operator' | 'value' | 'from' | 'to') => string;
  /** The label of the first field of a range. */
  readonly filterFrom: string;
  /** The label of the second field of a range. */
  readonly filterTo: string;
  /** The option of a `boolean` column that asks nothing. */
  readonly filterAnyValue: string;
  /** The label of the choice between `filterJoinAll` and `filterJoinAny`. */
  readonly filterJoin: string;
  /** A row must pass every condition. */
  readonly filterJoinAll: string;
  /** A row must pass at least one condition. */
  readonly filterJoinAny: string;
  /** The dialog's button that adds a condition. */
  readonly filterAddCondition: string;
  /** The button that removes the condition at `position`, from 1. */
  readonly filterRemoveCondition: (position: number) => string;
  /** The message under a field that needs a value. */
  readonly filterMissing: string;
  /** The message under a field whose value cannot be read. */
  readonly filterInvalid: string;
  /** The button that applies the dialog. */
  readonly filterApply: string;
  /** The button that closes the dialog and changes nothing. */
  readonly filterCancel: string;
  /**
   * Announced when the user selects or unselects rows (#275): "3 rows selected, 1 hidden by the
   * filters". `hidden` of the `count` rows do not pass the filters.
   */
  readonly rowsSelected: (count: number, hidden: number) => string;
  /** Announced after the user marks cells (#276): the size of the range. */
  readonly cellsSelected: (rows: number, columns: number) => string;
  /** The name of the status bar (#292). */
  readonly statusBar: string;
  /** In the status bar, how many marked cells are not blank; the numbers come formatted. */
  readonly statusCount: (count: string) => string;
  /** The sum of the marked numbers; announced too, after the size of the range. */
  readonly statusSum: (sum: string) => string;
  /** The average of the marked numbers. */
  readonly statusAverage: (average: string) => string;
  /** The smallest of the marked numbers. */
  readonly statusMin: (min: string) => string;
  /** The largest of the marked numbers. */
  readonly statusMax: (max: string) => string;
  /** The name of the side panel (#292); its list of columns has the title of the chooser. */
  readonly sidePanel: string;
  /** In the side panel, the title of the filters. */
  readonly panelFilters: string;
  /** Under a column without a filter. */
  readonly panelNoFilter: string;
  /** The button next to a filtered column. */
  readonly panelRemoveFilter: (header: string) => string;
  /** Announced when Escape ends the range. */
  readonly cellsCleared: string;
  /**
   * Announced after a fill (#276): how many cells the app was asked to change, and how many it refused
   * with `validate`.
   */
  readonly cellsFilled: (filled: number, refused: number) => string;
  /** Announced after Delete (#281): cells emptied, and cells `validate` or `parse` would not have empty. */
  readonly cellsEmptied: (emptied: number, refused: number) => string;
  /**
   * Announced after Ctrl+Z (#281): cells that got their value back, and cells left as they are because
   * they have another value since, or are gone.
   */
  readonly cellsUndone: (undone: number, left: number) => string;
  /** Announced after Ctrl+Y (#281), as `cellsUndone` is. */
  readonly cellsRedone: (redone: number, left: number) => string;
  /** Announced after Ctrl+Z with no change to take back. */
  readonly nothingToUndo: string;
  /** Announced after Ctrl+Y with no change to do again. */
  readonly nothingToRedo: string;
  /** Announced after the user copies cells (#277); 1 and 1 for one cell. */
  readonly cellsCopied: (rows: number, columns: number) => string;
  /** Announced after a paste (#277): cells pasted, and cells that could not be. */
  readonly cellsPasted: (pasted: number, refused: number) => string;
  /** The checkbox of a row (#275); `name` is the text of its row header, `''` without one. */
  readonly selectRow: (name: string) => string;
  /** The checkbox in the header, for every row that passes the filters. */
  readonly selectAllRows: string;
  /** The accessible name of the paginator's group (#269). */
  readonly pagination: string;
  /** The label of the paginator's page size `select`. */
  readonly rowsPerPage: string;
  /** The paginator's visible range, 1-based: "26–50 of 312", "26 of 26", "0 of 0". */
  readonly pageRange: (first: number, last: number, total: number) => string;
  /** The range announced after a paginator action, in words: "Rows 26 to 50 of 312". */
  readonly pageRangeSpoken: (first: number, last: number, total: number) => string;
  /** The paginator's button to the first page. */
  readonly firstPage: string;
  /** The paginator's button to the previous page. */
  readonly previousPage: string;
  /** The paginator's button to the next page. */
  readonly nextPage: string;
  /** The paginator's button to the last page. */
  readonly lastPage: string;
  /** The `loadMore` button, with the rows it adds: "Show 25 more", "Show 1 more" (PR 2). */
  readonly showMore: (count: number) => string;
  /** The `loadMore` button once every row is shown, `aria-disabled`. */
  readonly allRowsShown: string;
  /** The `loadMore` status, also announced after each press: "50 of 312 rows shown". */
  readonly rowsShown: (shown: number, total: number) => string;
  /** Instead of `rowsPerPage` when a server groups the rows: its pages are of groups (#785). */
  readonly groupsPerPage: string;
  /** Instead of `pageRangeSpoken`, for pages of groups: "Groups 26 to 50 of 312". */
  readonly groupPageRangeSpoken: (first: number, last: number, total: number) => string;
  /** Instead of `allRowsShown`, for pages of groups. */
  readonly allGroupsShown: string;
  /** Instead of `rowsShown`, for pages of groups: "50 of 312 groups shown". */
  readonly groupsShown: (shown: number, total: number) => string;
}

/** A complete set of texts, with the locale that formats dates and numbers alongside them. */
export interface WjGridTextSet {
  /** A BCP 47 tag for `Intl`, e.g. `'it'`. */
  readonly locale: string;
  /** The words, in that language. */
  readonly texts: WjGridTexts;
}

const EN_PERCENT = new Intl.NumberFormat('en', { style: 'percent' });
const IT_PERCENT = new Intl.NumberFormat('it', { style: 'percent' });

/** "26–50 of 312", "26 of 26", "0 of 0": the paginator's range (#269). */
function enPageRange(first: number, last: number, total: number): string {
  const range =
    first === last
      ? EN_NUMBER.format(last)
      : `${EN_NUMBER.format(first)}–${EN_NUMBER.format(last)}`;
  return `${range} of ${EN_NUMBER.format(total)}`;
}

/** "26–50 di 312", "26 di 26", "0 di 0". */
function itPageRange(first: number, last: number, total: number): string {
  const range =
    first === last
      ? IT_NUMBER.format(last)
      : `${IT_NUMBER.format(first)}–${IT_NUMBER.format(last)}`;
  return `${range} di ${IT_NUMBER.format(total)}`;
}

/** "Rows 26 to 50 of 312", "Row 26 of 26", "No rows". */
function enPageRangeSpoken(first: number, last: number, total: number): string {
  if (total === 0) return 'No rows';
  const of = `of ${EN_NUMBER.format(total)}`;
  return first === last
    ? `Row ${EN_NUMBER.format(first)} ${of}`
    : `Rows ${EN_NUMBER.format(first)} to ${EN_NUMBER.format(last)} ${of}`;
}

/** "Righe da 26 a 50 di 312", "Riga 26 di 26", "Nessuna riga". */
function itPageRangeSpoken(first: number, last: number, total: number): string {
  if (total === 0) return 'Nessuna riga';
  const of = `di ${IT_NUMBER.format(total)}`;
  return first === last
    ? `Riga ${IT_NUMBER.format(first)} ${of}`
    : `Righe da ${IT_NUMBER.format(first)} a ${IT_NUMBER.format(last)} ${of}`;
}

/** "Show 25 more", "Show 1 more": the `loadMore` button (#269). */
function enShowMore(count: number): string {
  return `Show ${EN_NUMBER.format(count)} more`;
}

/** "Mostra altre 25", "Mostra un'altra". */
function itShowMore(count: number): string {
  return IT_PLURAL.select(count) === 'one'
    ? "Mostra un'altra"
    : `Mostra altre ${IT_NUMBER.format(count)}`;
}

/** "50 of 312 rows shown", "1 of 1 row shown": the plural agrees with the total. */
function enRowsShown(shown: number, total: number): string {
  const rows = EN_PLURAL.select(total) === 'one' ? 'row' : 'rows';
  return `${EN_NUMBER.format(shown)} of ${EN_NUMBER.format(total)} ${rows} shown`;
}

/** "50 di 312 righe mostrate", "1 di 1 riga mostrata". */
function itRowsShown(shown: number, total: number): string {
  const rows = IT_PLURAL.select(total) === 'one' ? 'riga mostrata' : 'righe mostrate';
  return `${IT_NUMBER.format(shown)} di ${IT_NUMBER.format(total)} ${rows}`;
}

/** "1 column shown", "3 columns shown". */
function enColumnsShown(count: number): string {
  return `${count} ${EN_PLURAL.select(count) === 'one' ? 'column' : 'columns'} shown`;
}

/** "1 colonna mostrata", "3 colonne mostrate". */
function itColumnsShown(count: number): string {
  return IT_PLURAL.select(count) === 'one'
    ? `${count} colonna mostrata`
    : `${count} colonne mostrate`;
}

/** "column 2", "columns 2 to 4": the shown columns of a group (#447). */
function columnsEn(span: number, position: number): string {
  return span === 1 ? `column ${position}` : `columns ${position} to ${position + span - 1}`;
}

/** Italian articles before "colonna" and "colonne", with the preposition they follow. */
const IT_ARTICLES = { none: ['', ''], to: ['alla ', 'alle '], in: ['nella ', 'nelle '] } as const;

/** "colonna 2", "alle colonne da 2 a 4": the shown columns of a group (#447). */
function columnsIt(span: number, position: number, preposition: keyof typeof IT_ARTICLES): string {
  const [one, many] = IT_ARTICLES[preposition];
  return span === 1
    ? `${one}colonna ${position}`
    : `${many}colonne da ${position} a ${position + span - 1}`;
}

/** English, the grid's default. */
export const WJ_GRID_EN: WjGridTextSet = {
  locale: 'en',
  texts: {
    yes: 'Yes',
    no: 'No',
    rowsLoading: 'Loading',
    noRows: 'No rows',
    noMatchingRows: 'No rows match the filters',
    rowsFailed: 'Could not load the rows',
    retry: 'Try again',
    moreRowsLoading: 'Loading more rows',
    moreRowsFailed: 'More rows could not be loaded',
    rowsLoaded: (count, total) =>
      total === null
        ? `${EN_NUMBER.format(count)} ${count === 1 ? 'row' : 'rows'} loaded`
        : `${EN_NUMBER.format(count)} of ${EN_NUMBER.format(total)} rows loaded`,
    sortAscending: 'ascending',
    sortDescending: 'descending',
    sortedBy: (keys) =>
      `Sorted by ${keys.map((key) => `${key.header}, ${key.direction}`).join(', then by ')}`,
    notSorted: 'Not sorted',
    sortHint: 'Enter to sort, Shift+Enter to add a sort key',
    sortKey: (position, direction) => `sort key ${position}, ${direction}`,
    resizeHint: 'Ctrl+Enter to resize',
    resizeStarted: (header) =>
      `Resizing ${header}. Left and Right arrows change the width, or click in the header to place the edge. End fits, Enter confirms, Delete resets, Escape cancels`,
    columnWidth: (header, share) => `${header}, ${EN_PERCENT.format(share)} of the grid width`,
    widthMinimum: (header) => `${header}, minimum width`,
    widthMaximum: (header) => `${header}, maximum width`,
    widthSet: (header, share) =>
      `Width set: ${header}, ${EN_PERCENT.format(share)} of the grid width`,
    widthCancelled: (header, share) =>
      `Resize cancelled: ${header}, ${EN_PERCENT.format(share)} of the grid width`,
    widthReset: (header) => `${header}, automatic width`,
    widthFitted: (header, share) =>
      `${header} fitted, ${EN_PERCENT.format(share)} of the grid width`,
    widthsReset: 'All column widths reset',
    menuLabel: (header) => `${header} column menu`,
    cellMenuLabel: 'Cell menu',
    editCell: 'Edit',
    notANumber: 'Not a number',
    notADate: 'Not a date',
    notReadable: 'Cannot be read',
    cellChanged: 'Changed',
    cellNotChanged: (reason) => (reason ? `Not changed: ${reason}` : 'Not changed'),
    cellNotValid: (cell, message) => `${cell}: ${message}`,
    copyCells: 'Copy',
    pasteCells: 'Paste',
    fillDown: 'Fill down',
    markUpToHere: 'Select up to here',
    notCopied: 'Could not copy',
    nothingPasted: 'Nothing pasted',
    menuHint: 'Alt+Down arrow or Shift+F10 for the column menu',
    groupMenuLabel: (header) => `${header} group menu`,
    groupMenuHint: 'Alt+Down arrow or Shift+F10 for the group menu',
    menuResize: 'Resize',
    menuFit: 'Fit to content',
    menuResetWidth: 'Reset width',
    menuResetWidths: 'Reset widths',
    menuResetAllWidths: 'Reset all widths',
    menuSortAscending: 'Sort ascending',
    menuSortDescending: 'Sort descending',
    menuAddToSort: 'Add to sort',
    menuRemoveFromSort: 'Remove from sort',
    menuMove: 'Move column',
    moveStarted: (header, position, count) =>
      `Moving ${header}, column ${position} of ${count}. Arrows move, Enter keeps, Escape cancels`,
    columnPosition: (header, position, count) => `${header}, column ${position} of ${count}`,
    columnMoved: (header, position, count) => `${header} moved to column ${position} of ${count}`,
    moveCancelled: (header, position, count) =>
      `Move cancelled, ${header} stays in column ${position} of ${count}`,
    keptInGroup: (group) => `stays in group ${group}`,
    menuMoveGroup: (group) => `Move group ${group}`,
    groupMoveStarted: (group, span, position, count) =>
      `Moving group ${group}, ${columnsEn(span, position)} of ${count}. Arrows move, Enter keeps, Escape cancels`,
    groupPosition: (group, span, position, count) =>
      `Group ${group}, ${columnsEn(span, position)} of ${count}`,
    groupMoved: (group, span, position, count) =>
      `Group ${group} moved to ${columnsEn(span, position)} of ${count}`,
    groupMoveCancelled: (group, span, position, count) =>
      `Move cancelled, group ${group} stays in ${columnsEn(span, position)} of ${count}`,
    menuHide: 'Hide column',
    menuHideGroup: (group) => `Hide group ${group}`,
    menuColumns: 'Columns…',
    menuPinLeft: 'Pin left',
    menuPinRight: 'Pin right',
    menuUnpin: 'Unpin',
    pinNoSpace: 'Not enough space',
    pinPaused: 'Paused: not enough space',
    columnPinnedLeft: (header) => `${header} pinned left`,
    columnPinnedRight: (header) => `${header} pinned right`,
    columnUnpinned: (header) => `${header} unpinned`,
    groupPinnedLeft: (header) => `${header} pinned left`,
    groupPinnedRight: (header) => `${header} pinned right`,
    groupUnpinned: (header) => `${header} unpinned`,
    columnHidden: (header) => `${header} hidden`,
    columnShown: (header) => `${header} shown`,
    groupHidden: (header) => `${header} hidden`,
    groupShown: (header) => `${header} shown`,
    chooserShownOpening: (column, group) => `${column} shown, ${group} opened`,
    chooserShownClosing: (column, group) => `${column} shown, ${group} closed`,
    columnsReset: 'Columns reset',
    groupExpanded: (header, shownCount) => `${header} expanded, ${enColumnsShown(shownCount)}`,
    groupCollapsed: (header, shownCount) => `${header} collapsed, ${enColumnsShown(shownCount)}`,
    chooserTitle: 'Columns',
    chooserMoveUp: (header) => `Move ${header} up`,
    chooserMoveDown: (header) => `Move ${header} down`,
    chooserPosition: (header, position, count) => `${header}, position ${position} of ${count}`,
    chooserCannotHide: 'Cannot be hidden',
    chooserHiddenForSpace: 'Hidden: not enough space',
    chooserHiddenByCollapse: "Hidden: depends on its group's state",
    chooserPinnedLeft: 'Pinned left',
    chooserPinnedRight: 'Pinned right',
    chooserReset: 'Reset columns',
    chooserDone: 'Done',
    sortBy: 'Sort by',
    sortOption: (header, direction) => `${header}, ${direction}`,
    ...EN_GROUPING_TEXTS,
    ...EN_DETAIL_TEXTS,
    ...EN_EDITOR_TEXTS,
    ...EN_TREE_TEXTS,
    ...EN_MOVING_TEXTS,
    ...EN_FILTER_TEXTS,
    ...EN_FIND_TEXTS,
    ...EN_NOTE_TEXTS,
    ...EN_SPARKLINE_TEXTS,
    ...EN_SELECTION_TEXTS,
    ...EN_COMPANION_TEXTS,
    pagination: 'Pagination',
    rowsPerPage: 'Rows per page',
    pageRange: enPageRange,
    pageRangeSpoken: enPageRangeSpoken,
    firstPage: 'First page',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    lastPage: 'Last page',
    showMore: enShowMore,
    allRowsShown: 'All rows shown',
    rowsShown: enRowsShown,
  },
};

/** Italian, ready to use: `inject(WjGridIntl).use(WJ_GRID_IT)`. */
export const WJ_GRID_IT: WjGridTextSet = {
  locale: 'it',
  texts: {
    yes: 'Sì',
    no: 'No',
    rowsLoading: 'Caricamento',
    noRows: 'Nessuna riga',
    noMatchingRows: 'Nessuna riga corrisponde ai filtri',
    rowsFailed: 'Impossibile caricare le righe',
    retry: 'Riprova',
    moreRowsLoading: 'Caricamento di altre righe',
    moreRowsFailed: 'Impossibile caricare altre righe',
    rowsLoaded: (count, total) =>
      total === null
        ? `${IT_NUMBER.format(count)} ${count === 1 ? 'riga caricata' : 'righe caricate'}`
        : `${IT_NUMBER.format(count)} righe caricate su ${IT_NUMBER.format(total)}`,
    sortAscending: 'crescente',
    sortDescending: 'decrescente',
    sortedBy: (keys) =>
      `Ordinamento per ${keys.map((key) => `${key.header}, ${key.direction}`).join(', poi per ')}`,
    notSorted: 'Nessun ordinamento',
    sortHint: 'Invio per ordinare, Maiusc+Invio per aggiungere una chiave',
    sortKey: (position, direction) => `chiave di ordinamento ${position}, ${direction}`,
    resizeHint: 'Ctrl+Invio per ridimensionare',
    resizeStarted: (header) =>
      `Ridimensionamento di ${header}. Frecce sinistra e destra per la larghezza, oppure clic nell'intestazione per posizionare il bordo. Fine per adattare, Invio per confermare, Canc per ripristinare, Esc per annullare`,
    columnWidth: (header, share) =>
      `${header}, ${IT_PERCENT.format(share)} della larghezza della griglia`,
    widthMinimum: (header) => `${header}, larghezza minima`,
    widthMaximum: (header) => `${header}, larghezza massima`,
    widthSet: (header, share) =>
      `Larghezza impostata: ${header}, ${IT_PERCENT.format(share)} della larghezza della griglia`,
    widthCancelled: (header, share) =>
      `Ridimensionamento annullato: ${header}, ${IT_PERCENT.format(share)} della larghezza della griglia`,
    widthReset: (header) => `${header}, larghezza automatica`,
    widthFitted: (header, share) =>
      `${header} adattata, ${IT_PERCENT.format(share)} della larghezza della griglia`,
    widthsReset: 'Larghezze di tutte le colonne ripristinate',
    menuLabel: (header) => `Menu della colonna ${header}`,
    cellMenuLabel: 'Menu della cella',
    editCell: 'Modifica',
    notANumber: 'Non è un numero',
    notADate: 'Non è una data',
    notReadable: 'Valore non leggibile',
    cellChanged: 'Modificata',
    cellNotChanged: (reason) => (reason ? `Non modificata: ${reason}` : 'Non modificata'),
    cellNotValid: (cell, message) => `${cell}: ${message}`,
    copyCells: 'Copia',
    pasteCells: 'Incolla',
    fillDown: 'Riempi in giù',
    markUpToHere: 'Seleziona fino a qui',
    notCopied: 'Copia non riuscita',
    nothingPasted: 'Nessun dato incollato',
    menuHint: 'Alt+Freccia giù o Maiusc+F10 per il menu della colonna',
    groupMenuLabel: (header) => `Menu del gruppo ${header}`,
    groupMenuHint: 'Alt+Freccia giù o Maiusc+F10 per il menu del gruppo',
    menuResize: 'Ridimensiona',
    menuFit: 'Adatta al contenuto',
    menuResetWidth: 'Ripristina larghezza',
    menuResetWidths: 'Ripristina larghezze',
    menuResetAllWidths: 'Ripristina tutte le larghezze',
    menuSortAscending: 'Ordina in modo crescente',
    menuSortDescending: 'Ordina in modo decrescente',
    menuAddToSort: "Aggiungi all'ordinamento",
    menuRemoveFromSort: "Rimuovi dall'ordinamento",
    menuMove: 'Sposta colonna',
    moveStarted: (header, position, count) =>
      `Spostamento di ${header}, colonna ${position} di ${count}. Le frecce spostano, Invio conferma, Esc annulla`,
    columnPosition: (header, position, count) => `${header}, colonna ${position} di ${count}`,
    columnMoved: (header, position, count) =>
      `${header} spostata alla colonna ${position} di ${count}`,
    moveCancelled: (header, position, count) =>
      `Spostamento annullato, ${header} resta nella colonna ${position} di ${count}`,
    keptInGroup: (group) => `resta nel gruppo ${group}`,
    menuMoveGroup: (group) => `Sposta gruppo ${group}`,
    groupMoveStarted: (group, span, position, count) =>
      `Spostamento del gruppo ${group}, ${columnsIt(span, position, 'none')} di ${count}. Le frecce spostano, Invio conferma, Esc annulla`,
    groupPosition: (group, span, position, count) =>
      `Gruppo ${group}, ${columnsIt(span, position, 'none')} di ${count}`,
    groupMoved: (group, span, position, count) =>
      `Gruppo ${group} spostato ${columnsIt(span, position, 'to')} di ${count}`,
    groupMoveCancelled: (group, span, position, count) =>
      `Spostamento annullato, il gruppo ${group} resta ${columnsIt(span, position, 'in')} di ${count}`,
    menuHide: 'Nascondi colonna',
    menuHideGroup: (group) => `Nascondi gruppo ${group}`,
    menuColumns: 'Colonne…',
    menuPinLeft: 'Fissa a sinistra',
    menuPinRight: 'Fissa a destra',
    menuUnpin: 'Sblocca',
    pinNoSpace: 'Spazio insufficiente',
    pinPaused: 'In pausa: spazio insufficiente',
    columnPinnedLeft: (header) => `${header} fissata a sinistra`,
    columnPinnedRight: (header) => `${header} fissata a destra`,
    columnUnpinned: (header) => `${header} sbloccata`,
    groupPinnedLeft: (header) => `${header} fissato a sinistra`,
    groupPinnedRight: (header) => `${header} fissato a destra`,
    groupUnpinned: (header) => `${header} sbloccato`,
    columnHidden: (header) => `${header} nascosta`,
    columnShown: (header) => `${header} mostrata`,
    groupHidden: (header) => `${header} nascosto`,
    groupShown: (header) => `${header} mostrato`,
    chooserShownOpening: (column, group, count = 1) =>
      `${column} mostrata, ${group} ${count === 1 ? 'aperto' : 'aperti'}`,
    chooserShownClosing: (column, group, count = 1) =>
      `${column} mostrata, ${group} ${count === 1 ? 'chiuso' : 'chiusi'}`,
    columnsReset: 'Colonne ripristinate',
    groupExpanded: (header, shownCount) =>
      `${header}: gruppo espanso, ${itColumnsShown(shownCount)}`,
    groupCollapsed: (header, shownCount) =>
      `${header}: gruppo compresso, ${itColumnsShown(shownCount)}`,
    chooserTitle: 'Colonne',
    chooserMoveUp: (header) => `Sposta ${header} su`,
    chooserMoveDown: (header) => `Sposta ${header} giù`,
    chooserPosition: (header, position, count) => `${header}, posizione ${position} di ${count}`,
    chooserCannotHide: 'Non può essere nascosta',
    chooserHiddenForSpace: 'Nascosta: spazio insufficiente',
    chooserHiddenByCollapse: 'Nascosta: dipende dallo stato del gruppo',
    chooserPinnedLeft: 'Fissata a sinistra',
    chooserPinnedRight: 'Fissata a destra',
    chooserReset: 'Ripristina colonne',
    chooserDone: 'Fatto',
    sortBy: 'Ordina per',
    sortOption: (header, direction) => `${header}, ${direction}`,
    ...IT_GROUPING_TEXTS,
    ...IT_DETAIL_TEXTS,
    ...IT_EDITOR_TEXTS,
    ...IT_TREE_TEXTS,
    ...IT_MOVING_TEXTS,
    ...IT_FILTER_TEXTS,
    ...IT_FIND_TEXTS,
    ...IT_NOTE_TEXTS,
    ...IT_SPARKLINE_TEXTS,
    ...IT_SELECTION_TEXTS,
    ...IT_COMPANION_TEXTS,
    pagination: 'Paginazione',
    rowsPerPage: 'Righe per pagina',
    pageRange: itPageRange,
    pageRangeSpoken: itPageRangeSpoken,
    firstPage: 'Prima pagina',
    previousPage: 'Pagina precedente',
    nextPage: 'Pagina successiva',
    lastPage: 'Ultima pagina',
    showMore: itShowMore,
    allRowsShown: 'Tutte le righe mostrate',
    rowsShown: itRowsShown,
  },
};
