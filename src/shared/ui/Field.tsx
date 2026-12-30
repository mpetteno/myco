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
  /** The label is read out and not written: the field stands in a row, beside what names it. */
  labelHidden?: boolean;
};

/**
 * The frame the kit's fields share: a label with its control and, under them, the hint and
 * the error. Those stay outside the label, so the control's name is the label alone and they
 * are read as its description.
 */
export function Field({ id, label, hint, error, children, after, announced = false, labelHidden = false }: FieldProps) {
  const labelled = (
    <label htmlFor={id} className={`block min-w-0 flex-1 text-sm font-medium ${labelHidden ? '' : 'space-y-2'}`}>
      <span className={labelHidden ? 'sr-only' : undefined}>{label}</span>
      {children}
    </label>
  );
  return (
    // In a row the line of an error that is not there yet takes no room under the field.
    <div className={`min-w-0 ${labelHidden ? '*:not-first:mt-1.5' : 'space-y-1.5'}`}>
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
