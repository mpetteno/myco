import type { ComponentProps } from 'react';

import { fieldBox } from './classNames';
import { Field } from './Field';
import { describedBy } from './fieldNotes';
import type { FieldNotes } from './fieldNotes';
import { useScopedId } from './FieldScope';
import { keepValueOnWheel } from './numberInput';

type NumberFieldProps = ComponentProps<'input'> &
  FieldNotes & {
    id: string;
    label: string;
    /** Written in brackets after the label. `cm` unless given; an empty text leaves it out. */
    unit?: string;
  };

export function NumberField({ id, label, unit = 'cm', hint, error, ...props }: NumberFieldProps) {
  id = useScopedId(id);
  const name = (
    <>
      {label} <span className="font-normal text-stone-600 dark:text-stone-400">{unit && `(${unit})`}</span>
    </>
  );
  return (
    <Field id={id} label={name} hint={hint} error={error}>
      <input
        {...props}
        {...describedBy(id, { hint, error }, props)}
        id={id}
        type="number"
        onWheel={keepValueOnWheel}
        inputMode="decimal"
        className={`min-h-12 w-full px-3 ${fieldBox}`}
      />
    </Field>
  );
}
