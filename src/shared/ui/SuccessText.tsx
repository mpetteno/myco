import type { ComponentProps } from 'react';

/** A paragraph that confirms what was done. While it has no text it takes no room. */
export function SuccessText(props: Omit<ComponentProps<'p'>, 'className'>) {
  return <p {...props} className="text-sm text-green-800 empty:hidden dark:text-green-400" />;
}
