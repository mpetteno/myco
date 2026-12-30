import type { ComponentProps } from 'react';

import { FieldErrorsScope } from './fieldErrors';
import type { FieldCheck } from './useFieldCheck';

type Props = Omit<ComponentProps<'form'>, 'noValidate' | 'onChange'> & {
  /** From `useFieldCheck`, whose `passes` the form's submit asks. */
  check: FieldCheck;
};

/** A form that says what is wrong at each field, in the app's language, in place of the browser's bubble. */
export function CheckedForm({ check, ...props }: Props) {
  return (
    <FieldErrorsScope value={check.errors}>
      <form {...props} noValidate onChange={check.recheck} />
    </FieldErrorsScope>
  );
}
