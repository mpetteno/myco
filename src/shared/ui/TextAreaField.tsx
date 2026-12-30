import type { ComponentProps } from 'react';

import { fieldBox } from './classNames';
import { Field } from './Field';
import { useFieldError } from './fieldErrors';
import { describedBy } from './fieldNotes';
import type { FieldNotes } from './fieldNotes';
import { useScopedId } from './FieldScope';

type TextAreaFieldProps = ComponentProps<'textarea'> &
  FieldNotes & {
    id: string;
    label: string;
    /** The label is read out and not written: the field stands under a title that already names it. */
    labelHidden?: boolean;
    /** As tall as its text, from one line of a list up: for a line among others, which the usual box would leave mostly empty. */
    compact?: boolean;
  };

/** Text of several lines: a box of four lines to start with, or a `compact` one that grows with what is typed. */
export function TextAreaField({ id, label, hint, error, labelHidden, compact, ...props }: TextAreaFieldProps) {
  const scopedId = useScopedId(id);
  error = useFieldError(scopedId, error);
  return (
    <Field id={scopedId} label={label} hint={hint} error={error} labelHidden={labelHidden}>
      <textarea
        {...props}
        {...describedBy(scopedId, { hint, error }, props)}
        id={scopedId}
        className={`block w-full resize-y px-3 ${compact ? 'field-sizing-content min-h-12' : 'min-h-24'} ${fieldBox}`}
      />
    </Field>
  );
}
