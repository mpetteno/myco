import type { ActivityWork } from '@/domain/activities/activityWork';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The work of an activity to read: it is ticked in the planner and where the activity is edited. */
export function ActivityWorkPreview({ work, open = false }: { work: Partial<ActivityWork>; open?: boolean }) {
  const { t } = useI18n();
  const items = work.workItems ?? [];
  if (!work.workRecap && !items.length) return null;
  const recap = repeatsItems(work) ? undefined : work.workRecap;
  return (
    <details open={open} className="rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">{t('work.title')}</summary>
      <div className="space-y-3 pt-2">
        {recap && <p className="text-sm break-words whitespace-pre-wrap text-stone-600 dark:text-stone-400">{recap}</p>}
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {items.map((item) => (
            <li key={item.id} className="break-words">
              {item.text}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

// Whether the summary says, line by line, what the list under it says: the work of prepared ground does.
function repeatsItems({ workRecap = '', workItems = [] }: Partial<ActivityWork>): boolean {
  const lines = workRecap.split('\n').map((line) => line.trim());
  const texts = workItems.map((item) => item.text.trim());
  return lines.filter(Boolean).join('\n') === texts.join('\n');
}
