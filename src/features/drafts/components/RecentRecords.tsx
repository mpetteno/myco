import { useState } from 'react';
import type { ReactNode } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

// How many records a list shows at first, and how many more each time it is asked for more.
const RECORDS_PER_STEP = 5;

export function RecentRecords<T>({
  items,
  empty,
  render,
}: {
  items: readonly T[];
  empty: string;
  render: (item: T) => ReactNode;
}) {
  const { t } = useI18n();
  const [limit, setLimit] = useState(RECORDS_PER_STEP);
  return items.length ? (
    <>
      <ol className="divide-y divide-stone-200 dark:divide-stone-700 [&>li]:py-2">
        {items.slice(0, limit).map(render)}
      </ol>
      {items.length > limit && (
        <Button variant="secondary" onClick={() => setLimit((value) => value + RECORDS_PER_STEP)}>
          {t('draftHistory.more')}
        </Button>
      )}
    </>
  ) : (
    <p>{empty}</p>
  );
}
