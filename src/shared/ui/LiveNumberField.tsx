import { useState } from 'react';
import type { ComponentProps } from 'react';

import { useChanged } from '@/shared/hooks/useChanged';

import { NumberField } from './NumberField';
import { usePressEnd } from './usePressEnd';

// No field of this kind has a hint yet, so it takes none.
type LiveNumberFieldProps = Omit<ComponentProps<typeof NumberField>, 'announced' | 'hint'> & {
  /** The value `onChange` gives an emptied field, which stays empty until it is left; 0 without one. */
  readonly emptyValue?: number;
  /**
   * Whether the owner takes a typed number; without it every number is passed on, and the owner says
   * what is wrong with one in `error`. A number it does not take, and an emptied field, stay as typed
   * and marked invalid, and `onChange` is not called: the owner keeps the last number it took, which
   * the field shows again once it is left.
   */
  readonly accepts?: (typed: number) => boolean;
};

// The text in the field. It is `open` while it stands for no value: the browser calls it no number
// yet, such as "2.", or the owner does not take it, which it is then `refused` for.
type Typed = { readonly text: string; readonly open: boolean; readonly refused: boolean };

/**
 * A number field whose value is taken at each key, not at a submit. While it is typed in, the field
 * keeps the text as typed, so the 0 of 0.5 stays although 0 is no amount, and its `error` waits: it
 * is shown, and announced, once the field is left. An error the field did not cause while it had the
 * focus is shown at once. Text that is no number changes nothing, and goes when the field is left.
 */
export function LiveNumberField({
  value,
  emptyValue = 0,
  accepts,
  error,
  onChange,
  onBlur,
  onFocus,
  ...props
}: LiveNumberFieldProps) {
  const [typed, setTyped] = useState<Typed>();
  const press = usePressEnd(typed !== undefined);
  // An open text changes no value, so a value that changes under it comes from elsewhere, and takes its place.
  if (useChanged([value]) && typed?.open) setTyped(undefined);
  // Undo can change the value under the text, which is then no longer what the field holds.
  const current = typed && (typed.open || (typed.text === '' ? emptyValue : Number(typed.text)) === Number(value));
  return (
    <NumberField
      {...props}
      announced
      value={current ? typed.text : value}
      error={typed === undefined ? error : undefined}
      aria-invalid={(current && typed.refused) || props['aria-invalid']}
      onFocus={(event) => {
        press.cancel();
        onFocus?.(event);
      }}
      onChange={(event) => {
        const field = event.currentTarget;
        const unfinished = field.validity.badInput;
        const refused = !!accepts && (unfinished || field.value === '' || !accepts(Number(field.value)));
        // A refused text is held without the focus too: nothing else says that it was not taken.
        const held = document.activeElement === field || refused;
        setTyped(held ? { text: field.value, open: unfinished || refused, refused } : undefined);
        if (!unfinished && !refused) onChange?.(event);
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
