import type { ComponentProps, ReactNode } from 'react';

type CheckboxFieldProps = Omit<ComponentProps<'input'>, 'className' | 'type'> & {
  /** What the box stands for, written after it. Pressing it ticks the box. */
  label: ReactNode;
};

/** A box to tick with its label, in a row tall enough to press with a finger. */
export function CheckboxField({ label, ...props }: CheckboxFieldProps) {
  return (
    <label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-55">
      <input
        {...props}
        type="checkbox"
        className="h-5 w-5 shrink-0 cursor-pointer accent-green-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:cursor-not-allowed dark:accent-green-500"
      />
      <span className="min-w-0 break-words">{label}</span>
    </label>
  );
}
