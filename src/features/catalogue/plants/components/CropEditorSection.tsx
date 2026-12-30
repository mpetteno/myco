import type { ReactNode } from 'react';

import { raisedGround } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  id: string;
  title: string;
  /** What the closed block says it holds. */
  summary: string;
  description?: string;
  children: ReactNode;
};

/** One block of a crop's or a family's page. It starts closed, and its closed line says what it holds. */
export function CropEditorSection({ id, title, summary, description, children }: Props) {
  const headingId = useScopedId(id);
  return (
    <section aria-labelledby={headingId}>
      <Disclosure
        title={
          <h4 id={headingId} className="text-base font-semibold">
            {title}
          </h4>
        }
        description={summary}
        className={raisedGround}
      >
        {description && <p className="text-sm text-stone-600 dark:text-stone-400">{description}</p>}
        {children}
      </Disclosure>
    </section>
  );
}
