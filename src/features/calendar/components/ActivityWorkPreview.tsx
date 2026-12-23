import type { ActivityWork } from '@/domain/activities/activityWork';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function ActivityWorkPreview({ work, open = false }: { work: Partial<ActivityWork>; open?: boolean }) {
  const { t } = useI18n();
  const items = work.workItems ?? [];
  if (!work.workRecap && !items.length) return null;
  return (
    <details open={open} className="rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
        {t('work.title')} ·{' '}
        {t('work.checkedCount', { done: items.filter((item) => item.done).length, total: items.length })}
      </summary>
      <div className="space-y-3 pt-2">
        {work.workRecap && (
          <p className="text-sm break-words whitespace-pre-wrap text-stone-600 dark:text-stone-400">{work.workRecap}</p>
        )}
        <ul className="space-y-2 text-sm">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-2">
              <span
                role="img"
                aria-label={t(item.done ? 'work.checkedItem' : 'work.uncheckedItem')}
                className="shrink-0"
              >
                {item.done ? '☑' : '☐'}
              </span>
              <span
                className={`min-w-0 break-words ${item.done ? 'text-stone-600 line-through dark:text-stone-400' : ''}`}
              >
                {item.text}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
