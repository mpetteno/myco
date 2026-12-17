import type { ComponentProps } from 'react';

import { selectBox } from './classNames';

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return <select {...props} className={`min-h-11 ${selectBox} ${className}`} />;
}
