import type { ComponentProps } from 'react';

import { fieldBox } from './classNames';
import { Field } from './Field';
import { useFieldError } from './fieldErrors';
import { describedBy } from './fieldNotes';
import type { FieldNotes } from './fieldNotes';
import { useScopedId } from './FieldScope';

type TextFieldProps = ComponentProps<'input'> & FieldNotes & { id: string; label: string };

/** A line of text. The phone suggests nothing for it, as a contact's name for a bed, unless `autoComplete` says what it holds. */
export function TextField({ id, label, hint, error, type = 'text', autoComplete = 'off', ...props }: TextFieldProps) {
  id = useScopedId(id);
  error = useFieldError(id, error);
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input
        {...props}
        {...describedBy(id, { hint, error }, props)}
        id={id}
        type={type}
        autoComplete={autoComplete}
        className={`min-h-12 w-full px-3 ${fieldBox}`}
      />
    </Field>
  );
}
