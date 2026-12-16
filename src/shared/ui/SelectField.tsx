import type { ComponentProps } from 'react';

import { selectBox } from './classNames';
import { Field } from './Field';
import { describedBy } from './fieldNotes';
import type { FieldNotes } from './fieldNotes';
import { useScopedId } from './FieldScope';

type SelectFieldProps = ComponentProps<'select'> & FieldNotes & { id: string; label: string };

export function SelectField({ id, label, hint, error, children, className = '', ...props }: SelectFieldProps) {
  id = useScopedId(id);
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <select
        {...props}
        {...describedBy(id, { hint, error }, props)}
        id={id}
        className={`block min-h-12 w-full ${selectBox} ${className}`.trimEnd()}
      >
        {children}
      </select>
    </Field>
  );
}
