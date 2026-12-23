import { useId, useState } from 'react';

import { fieldBox } from './classNames';
import { Field } from './Field';
import { useScopedId } from './FieldScope';
import { keepValueOnWheel } from './numberInput';

type Props = {
  /** The id of the control. One is made up when a list of fields has none to give. */
  id?: string;
  label: string;
  count: number;
  minimum: number;
  maximum: number;
  disabled?: boolean;
  /** Called with each whole count from the minimum to the maximum; anything else typed is not a count. */
  onCount: (count: number) => void;
};

/**
 * A whole-number field that can be emptied while a new count is typed. Emptied, it reads as 0 when
 * the minimum is 0 and otherwise keeps the last count, which it shows again when it loses focus.
 */
export function CountField({ id, label, count, minimum, maximum, disabled, onCount }: Props) {
  const ownId = useId();
  const scopedId = useScopedId(id ?? ownId);
  // The count the field was emptied at; it shows empty only while the count stays that.
  const [emptiedAt, setEmptiedAt] = useState<number>();
  return (
    <Field id={scopedId} label={label}>
      <input
        id={scopedId}
        type="number"
        onWheel={keepValueOnWheel}
        inputMode="numeric"
        min={minimum}
        step={1}
        max={maximum}
        className={`min-h-12 w-full px-3 ${fieldBox}`}
        disabled={disabled}
        value={emptiedAt === count ? '' : count}
        onBlur={() => setEmptiedAt(undefined)}
        onChange={(event) => {
          const text = event.target.value;
          if (text === '') {
            const next = minimum === 0 ? 0 : count;
            setEmptiedAt(next);
            if (next !== count) onCount(next);
            return;
          }
          const value = Number(text);
          if (!Number.isSafeInteger(value) || value < minimum || value > maximum) return;
          setEmptiedAt(undefined);
          if (value !== count) onCount(value);
        }}
      />
    </Field>
  );
}
