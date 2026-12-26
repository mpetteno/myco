import type { ReactNode } from 'react';

import { faintText } from '@/shared/ui/classNames';

type Props = {
  title: string;
  /** What the entry belongs to, under its name: a crop's family, a cultivar's crop. */
  detail?: string;
  actions?: ReactNode;
  titleLevel?: 3 | 4;
};

export function CatalogueEntryRow({ title, detail, actions, titleLevel = 3 }: Props) {
  const Heading = titleLevel === 4 ? 'h4' : 'h3';
  return (
    <li className="catalogue-entry-row flex items-center justify-between gap-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <div className="min-w-0">
        <Heading className="font-medium break-words">{title}</Heading>
        {detail && <p className={`break-words ${faintText}`}>{detail}</p>}
      </div>
      {actions && <div className="flex shrink-0 gap-2 [&>button]:w-auto">{actions}</div>}
    </li>
  );
}
