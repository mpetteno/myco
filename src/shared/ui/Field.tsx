import type { ReactNode } from 'react';

import { ErrorText } from './ErrorText';
import { errorId, hintId } from './fieldNotes';
import type { FieldNotes } from './fieldNotes';
import { Hint } from './Hint';

type FieldProps = FieldNotes & {
  /** The control's id, with its scopes. The hint and the error take their ids from it. */
  id: string;
  label: ReactNode;
  /** The control, with the attributes of `describedBy`. */
  children: ReactNode;
};

/**
 * The frame the kit's fields share: a label with its control and, under them, the hint and
 * the error. Those stay outside the label, so the control's name is the label alone and they
 * are read as its description.
 */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block space-y-2 text-sm font-medium">
        <span>{label}</span>
        {children}
      </label>
      {hint && <Hint id={hintId(id)}>{hint}</Hint>}
      {error && <ErrorText id={errorId(id)}>{error}</ErrorText>}
    </div>
  );
}
