import type { ComponentProps } from 'react';

import { choiceHandler } from './choice';
import type { Choice } from './choice';
import { selectBox } from './classNames';

type SelectProps<T extends string> = ComponentProps<'select'> & Choice<T>;

export function Select<const T extends string = string>({
  className = '',
  values,
  onChoose,
  onChange,
  ...props
}: SelectProps<T>) {
  return (
    <select
      {...props}
      onChange={choiceHandler({ values, onChoose }, onChange)}
      className={`min-h-11 ${selectBox} ${className}`}
    />
  );
}
