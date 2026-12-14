import type { ComponentProps } from 'react';

import { useScopedId } from './FieldScope';
import { Select } from './Select';

type SelectFieldProps = ComponentProps<'select'> & { id: string; label: string };

export function SelectField({ id, label, children, className = '', ...props }: SelectFieldProps) {
  id = useScopedId(id);
  return (
    <label htmlFor={id} className="block min-w-0 space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      <Select {...props} id={id} className={`block w-full ${className}`}>
        {children}
      </Select>
    </label>
  );
}
