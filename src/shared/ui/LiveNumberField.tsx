import { useState } from 'react';
import type { ComponentProps } from 'react';

import { NumberField } from './NumberField';
import { usePressEnd } from './usePressEnd';

type LiveNumberFieldProps = Omit<ComponentProps<typeof NumberField>, 'announced'>;

// The text in the field; the browser calls it unfinished while it is no number, such as "2.".
type Typed = { readonly text: string; readonly unfinished: boolean };

/**
 * A number field whose value is taken at each key, not at a submit. While it is typed in, the field
 * keeps the text as typed, so the 0 of 0.5 stays although 0 is no amount, and its `error` waits: it
 * is shown, and announced, once the field is left. An error the field did not cause while it had the
 * focus is shown at once. Text that is no number changes nothing, and goes when the field is left.
 */
export function LiveNumberField({ value, error, onChange, onBlur, onFocus, ...props }: LiveNumberFieldProps) {
  const [typed, setTyped] = useState<Typed>();
  const press = usePressEnd(typed !== undefined);
  // Undo can change the value under the text, which is then no longer what the field holds.
  const current = typed && (typed.unfinished || Number(typed.text) === Number(value));
  return (
    <NumberField
      {...props}
      announced
      value={current ? typed.text : value}
      error={typed === undefined ? error : undefined}
      onFocus={(event) => {
        press.cancel();
        onFocus?.(event);
      }}
      onChange={(event) => {
        const field = event.currentTarget;
        const unfinished = field.validity.badInput;
        setTyped(document.activeElement === field ? { text: field.value, unfinished } : undefined);
        if (!unfinished) onChange?.(event);
      }}
      onBlur={(event) => {
        const field = event.currentTarget;
        press.afterPress(() => {
          // React sees an empty value here already, so it would leave the text on the screen.
          if (field.validity.badInput) field.value = '';
          setTyped(undefined);
        });
        onBlur?.(event);
      }}
    />
  );
}
