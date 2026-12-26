/** How many rows the user can select: one, or any number (#275). */
export type WjGridRowSelection = 'single' | 'multiple';

/** What "every row" is to the user who selects them all (#285): those the filters leave, or all. */
export type WjGridSelectAllRows = 'filtered' | 'all';

/** What selecting a row of a tree selects (#286): it with all the rows under it, or it alone. */
export type WjGridTreeSelection = 'descendants' | 'self';
