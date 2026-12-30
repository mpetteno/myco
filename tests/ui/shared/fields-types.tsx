/*
 * Type tests for the kit's selects as a typed choice: lines the type checker must refuse.
 * `npm run typecheck` reads this file, and fails on a `@ts-expect-error` under which nothing
 * is wrong.
 */

import { Select } from '@/shared/ui/Select';
import { SelectField } from '@/shared/ui/SelectField';

const units = ['g', 'kg'] as const;

const useGrams = (unit: 'g') => unit;

/** The handler is given a value of the list, so one that takes fewer values is refused. */
export const narrowerHandler = (
  // @ts-expect-error -- 'kg' is in the list and the handler does not take it
  <SelectField id="unit" label="Unit" values={units} onChoose={useGrams} />
);

/** The same holds for the select without a label of its own. */
export const narrowerHandlerOnSelect = (
  // @ts-expect-error -- 'kg' is in the list and the handler does not take it
  <Select aria-label="Unit" values={units} onChoose={useGrams} />
);

/** A handler without the values would never be called, so it is refused. */
export const handlerWithoutValues = (
  // @ts-expect-error -- onChoose needs the values it hands out
  <SelectField id="unit" label="Unit" onChoose={(unit: string) => unit} />
);

/** The values without a handler would choose nothing, so they are refused too. */
export const valuesWithoutHandler = (
  // @ts-expect-error -- the values need a handler to hand them to
  <Select aria-label="Unit" values={units} />
);

/** A handler that takes every value of the list is accepted, and knows the value's type. */
export const typedHandler = (
  <SelectField id="unit" label="Unit" values={units} onChoose={(unit: (typeof units)[number]) => unit} />
);
