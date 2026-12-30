import type { ComponentProps } from 'react';

/** A paragraph that confirms what was done. While it has no text it stays in the
 * page and takes no room, so with `role="status"` its text is announced when it arrives. */
export function SuccessText(props: Omit<ComponentProps<'p'>, 'className'>) {
  return <p {...props} className="text-sm text-green-800 empty:sr-only dark:text-green-400" />;
}
