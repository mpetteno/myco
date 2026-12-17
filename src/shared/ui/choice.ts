/*
 * A select as a typed choice: given the values a person may choose, it hands its handler one
 * of them. Select and SelectField share this.
 */

import type { ChangeEvent, ChangeEventHandler } from 'react';

import { isOneOf } from '@/shared/types/isOneOf';

/** What makes a select a typed choice. */
export type Choice<T extends string> = {
  /** The values a person may choose. `onChoose` needs them. */
  values?: readonly T[];
  /** Called with the chosen value when it is one of `values`, and not otherwise. */
  onChoose?: (value: T) => void;
};

/** The change handler of a select with a `Choice`: the event's own handler first, then the choice. */
export function choiceHandler<T extends string>(
  { values, onChoose }: Choice<T>,
  onChange: ChangeEventHandler<HTMLSelectElement> | undefined,
): ChangeEventHandler<HTMLSelectElement> {
  return (event: ChangeEvent<HTMLSelectElement>) => {
    onChange?.(event);
    const { value } = event.target;
    if (values && isOneOf(values, value)) onChoose?.(value);
  };
}
