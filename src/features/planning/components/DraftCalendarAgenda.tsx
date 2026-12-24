import type { DraftCalendarEntry } from '@/features/planning/types/draftPlanScreen';
import { entryActivityColors } from '@/features/planning/utils/draftCalendarLook';
import { statusLabels } from '@/features/planning/utils/statusLabels';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { keyedByText } from '@/shared/ui/listKeys';

type Props = {
  items: readonly DraftCalendarEntry[];
  onActivity: (id: string) => void;
};

/** The entries of the plan calendar's agenda or of its undated work, each with its status and its places. */
export function DraftCalendarAgenda({ items, onActivity }: Props) {
  const { t } = useI18n();
  return (
    <ul className="space-y-2">
      {items.map((entry) => (
        <li
          key={entry.id}
          className={`space-y-1 rounded-lg border-s-4 px-3 py-2 ${entryActivityColors[entry.activity] ?? 'border-stone-300 bg-stone-50 dark:border-stone-600 dark:bg-stone-900'}`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            {entry.activityId ? (
              // A link does not shrink: its box does, so a long title wraps inside the day, its text
              // in line with the places under it.
              <div className="-ms-2 min-w-0">
                <Button
                  type="button"
                  variant="link"
                  className="font-medium wrap-anywhere"
                  aria-describedby={`${entry.id}-calendar-scope`}
                  onClick={() => entry.activityId && onActivity(entry.activityId)}
                >
                  {entry.title}
                </Button>
              </div>
            ) : (
              <p className="text-sm font-medium wrap-anywhere">{entry.title}</p>
            )}
            {entry.status !== 'undated' && (
              <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
                {t(statusLabels[entry.status])}
              </span>
            )}
          </div>
          <ul id={`${entry.id}-calendar-scope`} className="space-y-1 text-xs text-stone-600 dark:text-stone-300">
            {keyedByText(entry.scopes, (scope) => scope).map(({ key, item: scope }) => (
              <li key={key}>{scope}</li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
