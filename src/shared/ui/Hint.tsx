import type { ComponentProps } from 'react';

import { mutedText } from './classNames';

type HintProps = ComponentProps<'p'> & {
  /** `xs` beside a field or a control; `sm` for a paragraph of its own. */
  size?: 'xs' | 'sm';
};

/** A paragraph of secondary text: an explanation, a unit, a count. */
export function Hint({ size = 'xs', className = '', ...props }: HintProps) {
  return <p {...props} className={`${size === 'sm' ? 'text-sm' : 'text-xs'} ${mutedText} ${className}`.trimEnd()} />;
}
