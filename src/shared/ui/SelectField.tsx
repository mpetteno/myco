import type { ComponentProps } from 'react';

import { choiceHandler } from './choice';
import type { Choice } from './choice';
import { selectBox } from './classNames';
import { Field } from './Field';
import { useFieldError } from './fieldErrors';
import { describedBy } from './fieldNotes';
import type { FieldNotes } from './fieldNotes';
import { useScopedId } from './FieldScope';

type SelectFieldProps<T extends string> = ComponentProps<'select'> &
  FieldNotes &
  Choice<T> & { id: string; label: string };

export function SelectField<const T extends string = string>({
  id,
  label,
  hint,
  error,
  children,
  className = '',
  values,
  onChoose,
  onChange,
  ...props
}: SelectFieldProps<T>) {
  id = useScopedId(id);
  error = useFieldError(id, error);
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <select
        {...props}
        {...describedBy(id, { hint, error }, props)}
        id={id}
        onChange={choiceHandler({ values, onChoose }, onChange)}
        className={`block min-h-12 w-full ${selectBox} ${className}`.trimEnd()}
      >
        {children}
      </select>
    </Field>
  );
}
