import type { DraftCalendarEntry } from '@/features/planning/types/draftPlanScreen';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

import { DraftCalendarEntries } from './DraftCalendarEntries';

type Props = {
  items: readonly DraftCalendarEntry[];
  onActivity: (id: string) => void;
};

// With more entries than this, those of several beds open one bed at a time.
const MOST_OPEN_TOGETHER = 8;

/** The entries of the plan calendar's agenda or of its undated work, by bed when they are of several. */
export function DraftCalendarAgenda({ items, onActivity }: Props) {
  const { t } = useI18n();
  const places = new Map<string, DraftCalendarEntry[]>();
  for (const entry of items) places.set(entry.place, [...(places.get(entry.place) ?? []), entry]);
  if (places.size < 2) return <DraftCalendarEntries items={items} onActivity={onActivity} />;
  return (
    <div className="space-y-2">
      {[...places].map(([place, entries]) => (
        <Disclosure
          key={place}
          open={items.length <= MOST_OPEN_TOGETHER}
          title={place}
          description={t('planning.placeCount', { count: entries.length })}
        >
          <DraftCalendarEntries items={entries} onActivity={onActivity} />
        </Disclosure>
      ))}
    </div>
  );
}
