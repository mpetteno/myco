import type { ReactNode } from 'react';

import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
};

export function CropEditorSection({ id, title, description, children }: Props) {
  const headingId = useScopedId(id);
  return (
    <section
      aria-labelledby={headingId}
      className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 sm:p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <div>
        <h4 id={headingId} className="font-semibold">
          {title}
        </h4>
        {description && <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{description}</p>}
      </div>
      {children}
    </section>
  );
}
