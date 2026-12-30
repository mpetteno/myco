import type { ComponentProps } from 'react';

import { dangerText } from './classNames';

/**
 * A paragraph that states what went wrong. While it has no text it takes no room, so it
 * can stay in the page with `role="alert"` and be announced when its text arrives.
 */
export function ErrorText(props: Omit<ComponentProps<'p'>, 'className'>) {
  return <p {...props} className={`text-sm empty:sr-only ${dangerText}`} />;
}
