import { useId, useState } from 'react';

import { MAX_AMENDMENT_GRAMS, validAmendmentGrams } from '@/domain/activities/amendments';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { LiveNumberField } from '@/shared/ui/LiveNumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { Select } from '@/shared/ui/Select';
import { GRAMS_PER_KG, massUnits } from '@/shared/units/mass';
import type { MassUnit } from '@/shared/units/mass';

type Props = {
  grams: number;
  /** The names a screen reader gives the amount and its unit. */
  label: string;
  unitLabel: string;
  onChange: (grams: number) => void;
};

// The number typed last, and the grams it came to in the unit it was typed in.
type Typed = { readonly amount: number; readonly grams: number };

const unitGrams = { g: 1, kg: GRAMS_PER_KG } as const satisfies Record<MassUnit, number>;

// Hides the noise of the arithmetic between the units.
const SIGNIFICANT_DIGITS = 8;

/** The amount of a material in grams or kilograms. An amount left empty, not above zero or above the most an activity keeps goes back to the last good one. */
export function AmendmentAmountField({ grams, label, unitLabel, onChange }: Props) {
  const id = useId();
  const [unit, setUnit] = useState<MassUnit>(grams < GRAMS_PER_KG ? 'g' : 'kg');
  const [typed, setTyped] = useState<Typed>();
  const { t } = useI18n();
  // An amount changed elsewhere takes the place of the one typed.
  const kept = typed && sameGrams(typed.grams, grams) ? typed : undefined;

  function take(amount: number, inUnit: MassUnit) {
    const next = amount * unitGrams[inUnit];
    // Digits that are too much in the unit chosen after them are let go: the field shows the amount it holds.
    if (!validAmendmentGrams(next)) {
      setTyped(undefined);
      return;
    }
    setTyped({ amount, grams: next });
    onChange(next);
  }

  return (
    <LiveNumberField
      id={id}
      label={label}
      labelHidden
      unit=""
      step="any"
      min={SMALLEST_POSITIVE_AMOUNT}
      max={MAX_AMENDMENT_GRAMS / unitGrams[unit]}
      value={kept ? String(kept.amount) : shownAmount(grams, unit)}
      accepts={(amount) => validAmendmentGrams(amount * unitGrams[unit])}
      onChange={(event) => take(Number(event.target.value), unit)}
      after={
        <Select
          aria-label={unitLabel || t('product.unit')}
          value={unit}
          values={massUnits}
          onChoose={(next) => {
            setUnit(next);
            // A number just typed keeps its digits and takes the unit chosen after it.
            if (kept) take(kept.amount, next);
          }}
        >
          <option>g</option>
          <option>kg</option>
        </Select>
      }
    />
  );
}

const shownAmount = (grams: number, unit: MassUnit) =>
  String(Number((grams / unitGrams[unit]).toPrecision(SIGNIFICANT_DIGITS)));

const sameGrams = (a: number, b: number) => a.toPrecision(SIGNIFICANT_DIGITS) === b.toPrecision(SIGNIFICANT_DIGITS);
