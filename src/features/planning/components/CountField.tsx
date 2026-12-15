import { useState } from 'react';

import { plainInput } from '@/shared/ui/classNames';

type Props = {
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
export function CountField({ label, count, minimum, maximum, disabled, onCount }: Props) {
  // The count the field was emptied at; it shows empty only while the count stays that.
  const [emptiedAt, setEmptiedAt] = useState<number>();
  return (
    <label className="block text-sm">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={minimum}
        step={1}
        max={maximum}
        className={plainInput}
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
    </label>
  );
}
