import type { WjGridTextSource } from '../i18n/text-source';
import { sanitizeState } from '../logic/grid-state';
import { textFold } from '../logic/text-fold';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import type { WjGridState } from '../model/wj-grid-state';
import type {
  WjGridStateAnswer,
  WjGridStateSchema,
  WjGridStateSchemaOptions,
} from '../model/wj-grid-state-schema';
import { itemOfFilter } from './answer-filter';
import { readAnswer } from './answer-parts';
import { stateWith } from './answer-state';
import { DIRECTIONS, jsonSchemaOf } from './json-schema';
import { keptFilters, stateChanges } from './state-changes';
import { type StateOffer, stateOffer } from './state-offer';
import { partsOfState } from './state-parts';

/**
 * Lets a language model of the app sort, filter and group a grid, and choose its columns (#894).
 * The app sends the question of a person with `jsonSchema`, and gives the answer to `read`: it
 * takes only what the columns allow, and says in words what changes.
 *
 * ```ts
 * private readonly schema = wjGridStateSchema(this.columns, inject(WjGridIntl), {
 *   values: { status: [{ key: 'open', label: 'Open' }] },
 * });
 *
 * protected async ask(question: string): Promise<void> {
 *   const { jsonSchema } = this.schema;
 *   const answer = await this.assistant.ask({ question, schema: jsonSchema });
 *   const { state } = this.schema.read(answer, this.api.getState());
 *   if (state) {
 *     this.api.setState(state);
 *   }
 * }
 * ```
 *
 * Nothing is sent anywhere by the grid. The schema has the headers of the columns and the values of
 * the options, and `write` has the operands of the filters: the app decides what it sends.
 */
export function wjGridStateSchema<T>(
  columns: readonly WjGridColumnBase<T>[],
  intl: WjGridTextSource,
  options: WjGridStateSchemaOptions = {},
): WjGridStateSchema {
  const offer = stateOffer(columns, options);
  return {
    jsonSchema: jsonSchemaOf(offer),
    read: (answer, given) => {
      const { state } = sanitizeState(given);
      const fold = textFold(intl.locale());
      const now = partsOfState(state, offer, fold);
      const reading = readAnswer(answer, { offer, fold, now, hasPivot: !!state.pivot });
      if (reading.problems) {
        return { problems: reading.problems };
      }
      const { parts, cannot } = reading;
      const after = stateWith(parts, state, now, offer);
      const wording = { columns, values: offer.values, intl, fold };
      const asked = new Set(parts.filters?.keys());
      return {
        state: after,
        changes: stateChanges(state, after, wording),
        kept: asked.size > 0 ? keptFilters(after, asked, wording) : [],
        cannot,
      } satisfies WjGridStateAnswer;
    },
    write: (given) => writeState(sanitizeState(given).state, offer, textFold(intl.locale())),
  };
}

/** The state in the shape of an answer; `null` for a part that cannot be said (#894, D10). */
function writeState(
  state: WjGridState,
  offer: StateOffer,
  fold: (text: string) => string,
): Readonly<Record<string, unknown>> {
  const { ids, branches } = offer;
  const { sort, filters, groupBy, shownColumns } = partsOfState(state, offer, fold);
  const keys = sort?.map(({ columnId, direction }) => ({
    columnId,
    direction: direction === DIRECTIONS.ascending ? 'ascending' : 'descending',
  }));
  const items =
    filters && [...filters].map(([id, filter]) => itemOfFilter(id, filter, { branches, fold }));
  return {
    ...(ids.sort && { sort: keys ?? null }),
    ...(ids.filters && { filters: items ?? null }),
    ...(ids.groupBy && { groupBy: groupBy ?? null }),
    ...(ids.shownColumns && { shownColumns: shownColumns ?? null }),
    cannot: null,
  };
}
