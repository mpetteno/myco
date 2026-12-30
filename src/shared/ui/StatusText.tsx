import type { ComponentProps } from 'react';

import { dangerText, mutedText } from './classNames';

type StatusTextProps = Omit<ComponentProps<'p'>, 'className' | 'role'> & {
  /** Says what went wrong: red, and read at once. Without it the line is read when the screen reader is idle. */
  alert?: boolean;
};

/**
 * A line that says what is happening, what was done or, as an alert, what went wrong. It
 * stays in the page while it has no text, taking no room, so its text is announced when it
 * arrives.
 */
export function StatusText({ alert = false, ...props }: StatusTextProps) {
  return (
    <p
      {...props}
      role={alert ? 'alert' : 'status'}
      className={`text-sm empty:sr-only ${alert ? dangerText : mutedText}`}
    />
  );
}
