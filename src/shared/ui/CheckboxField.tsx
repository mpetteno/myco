import { useId } from 'react';
import type { ComponentProps, ReactNode } from 'react';

import { dangerText } from './classNames';
import { errorId } from './fieldNotes';

type CheckboxFieldProps = Omit<ComponentProps<'input'>, 'className' | 'type'> & {
  /** What the box stands for, written after it. Pressing it ticks the box. */
  label: ReactNode;
  /**
   * The label is read out and not written: the box stands alone, beside what it chooses. What can be
   * pressed is as wide as it is tall, 8 px before the box and 16 px after it: leave that much free.
   */
  labelHidden?: boolean;
  /** What is wrong with the box as it is, written under its label. While it has text the box is marked invalid. */
  error?: string;
};

// The room to press around a box that stands alone, which takes no room of its own.
const pressRoom = "relative before:absolute before:inset-y-0 before:-start-2 before:-end-4 before:content-['']";

/** A box to tick with its label, in a row tall enough to press with a finger. */
export function CheckboxField({ label, labelHidden = false, error, ...props }: CheckboxFieldProps) {
  const id = useId();
  return (
    <label
      className={`flex min-h-11 min-w-0 cursor-pointer items-center gap-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-55 ${labelHidden ? pressRoom : ''}`}
    >
      <input
        {...props}
        type="checkbox"
        // The error stands inside the label, so the box is named by the label's own words.
        aria-labelledby={error ? id : props['aria-labelledby']}
        aria-describedby={error ? errorId(id) : props['aria-describedby']}
        aria-invalid={error ? true : props['aria-invalid']}
        className="h-5 w-5 shrink-0 cursor-pointer accent-green-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:cursor-not-allowed dark:accent-green-500"
      />
      <span className={labelHidden ? 'sr-only' : 'min-w-0 break-words'}>
        {error ? (
          <>
            <span id={id}>{label}</span>
            <span id={errorId(id)} className={`block ${dangerText}`}>
              {error}
            </span>
          </>
        ) : (
          label
        )}
      </span>
    </label>
  );
}
