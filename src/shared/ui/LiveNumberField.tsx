import { useState } from 'react';
import type { ComponentProps } from 'react';

import { NumberField } from './NumberField';

/**
 * A number field whose value is taken at each key, not at a submit. While it is typed in, the field
 * keeps the text as typed, so the 0 of 0.5 stays although 0 is no amount, and its `error` waits: it
 * is shown once the field is left. An error the field did not cause while it had the focus is shown
 * at once.
 */
export function LiveNumberField({ value, error, onChange, onBlur, ...props }: ComponentProps<typeof NumberField>) {
  const [typed, setTyped] = useState<string>();
  // Undo can change the value under the text, which is then no longer what the field holds.
  const current = typed !== undefined && Number(typed) === Number(value);
  return (
    <NumberField
      {...props}
      value={current ? typed : value}
      error={typed === undefined ? error : undefined}
      onChange={(event) => {
        const field = event.currentTarget;
        setTyped(document.activeElement === field ? field.value : undefined);
        onChange?.(event);
      }}
      onBlur={(event) => {
        setTyped(undefined);
        onBlur?.(event);
      }}
    />
  );
}
