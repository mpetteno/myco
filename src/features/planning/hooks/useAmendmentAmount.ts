/*
 * The amount of a soil amendment under review: the estimate in the chosen unit until the
 * gardener types their own, and whether the last try to add it was refused or done.
 */

import { useState } from 'react';

import { GRAMS_PER_KG } from '@/shared/units/mass';

/** The units an amendment amount is typed in. */
export const weightUnits = ['g', 'kg'] as const;

export type WeightUnit = (typeof weightUnits)[number];

/** The amount being reviewed and the changes the form makes to it. */
export type AmendmentAmount = {
  readonly amount: string;
  readonly unit: WeightUnit;
  readonly unitFactor: number;
  readonly invalid: boolean;
  readonly added: boolean;
  /** Back to the estimate, for a new product or area. */
  readonly reset: () => void;
  readonly edit: (amount: string) => void;
  readonly changeUnit: (unit: WeightUnit) => void;
  readonly refuse: () => void;
  readonly markAdded: (added: boolean) => void;
};

/** Holds the amount of an amendment, starting from the estimated grams. */
export function useAmendmentAmount(grams: number | undefined): AmendmentAmount {
  const [override, setOverride] = useState<string>();
  const [unit, setUnit] = useState<WeightUnit>('g');
  const [invalid, setInvalid] = useState(false);
  const [added, setAdded] = useState(false);
  const unitFactor = unit === 'kg' ? GRAMS_PER_KG : 1;
  const amount = override ?? (grams === undefined ? '' : String(Number((grams / unitFactor).toPrecision(8))));

  function reset() {
    setOverride(undefined);
    setInvalid(false);
    setAdded(false);
  }

  function edit(value: string) {
    setOverride(value);
    setInvalid(false);
    setAdded(false);
  }

  function changeUnit(value: WeightUnit) {
    setUnit(value);
    setInvalid(false);
    setAdded(false);
  }

  return {
    amount,
    unit,
    unitFactor,
    invalid,
    added,
    reset,
    edit,
    changeUnit,
    refuse: () => setInvalid(true),
    markAdded: setAdded,
  };
}
