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
  /** A control of its own beside the field's, such as a Today button. It is outside the label. */
  after?: ReactNode;
  /** Keeps the error's line in the page while empty, so its text is announced when it arrives. */
  announced?: boolean;
};

/**
 * The frame the kit's fields share: a label with its control and, under them, the hint and
 * the error. Those stay outside the label, so the control's name is the label alone and they
 * are read as its description.
 */
export function Field({ id, label, hint, error, children, after, announced = false }: FieldProps) {
  const labelled = (
    <label htmlFor={id} className="block min-w-0 flex-1 space-y-2 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
  return (
    <div className="min-w-0 space-y-1.5">
      {after ? (
        <div className="flex items-end gap-2">
          {labelled}
          {after}
        </div>
      ) : (
        labelled
      )}
      {hint && <Hint id={hintId(id)}>{hint}</Hint>}
      {(error || announced) && (
        <ErrorText id={errorId(id)} role={announced ? 'status' : undefined}>
          {error}
        </ErrorText>
      )}
    </div>
  );
}
