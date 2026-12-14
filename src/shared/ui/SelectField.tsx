import type { ComponentProps } from 'react';

import { useScopedId } from './FieldScope';

type SelectFieldProps = ComponentProps<'select'> & { id: string; label: string };

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return (
    <select
      {...props}
      className={`form-select min-h-11 min-w-0 cursor-pointer rounded-lg border border-stone-300 bg-white py-2 pl-3 text-base shadow-xs outline-none hover:border-stone-500 focus-visible:border-green-600 focus-visible:ring-2 focus-visible:ring-green-600/30 disabled:cursor-not-allowed disabled:opacity-55 dark:border-stone-700 dark:bg-stone-950 dark:hover:border-stone-400 ${className}`}
    />
  );
}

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
