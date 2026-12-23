import type { ComponentProps } from 'react';

import { fieldBox } from './classNames';
import { Field } from './Field';
import { useFieldError } from './fieldErrors';
import { describedBy } from './fieldNotes';
import type { FieldNotes } from './fieldNotes';
import { useScopedId } from './FieldScope';

type TextAreaFieldProps = ComponentProps<'textarea'> & FieldNotes & { id: string; label: string };

export function TextAreaField({ id, label, hint, error, ...props }: TextAreaFieldProps) {
  const scopedId = useScopedId(id);
  error = useFieldError(scopedId, error);
  return (
    <Field id={scopedId} label={label} hint={hint} error={error}>
      <textarea
        {...props}
        {...describedBy(scopedId, { hint, error }, props)}
        id={scopedId}
        className={`block min-h-24 w-full resize-y px-3 ${fieldBox}`}
      />
    </Field>
  );
}
