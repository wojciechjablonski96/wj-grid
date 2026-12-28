/** A control of one condition: `value` when it has one field, `from` and `to` for a range. */
export type ConditionControl = 'operator' | 'value' | 'from' | 'to';

/** The names that assistive technology reads for the controls of one condition. */
export type ConditionNames = Readonly<Record<ConditionControl, string>>;

export function conditionNames(nameOf: (control: ConditionControl) => string): ConditionNames {
  return {
    operator: nameOf('operator'),
    value: nameOf('value'),
    from: nameOf('from'),
    to: nameOf('to'),
  };
}
