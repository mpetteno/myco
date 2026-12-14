import type { TaskWork } from '@/domain/activities/taskWork';
import { MAX_WORK_ITEMS, MAX_WORK_ITEM_LENGTH, MAX_WORK_RECAP_LENGTH } from '@/domain/activities/taskWork';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { TextAreaField } from '@/shared/ui/TextAreaField';

export function TaskWorkFields({
  work,
  pending,
  onChange,
  onGenerate,
  recapId = 'task-work-recap',
}: {
  work: TaskWork;
  pending: boolean;
  onChange: (work: TaskWork) => void;
  onGenerate: () => void;
  recapId?: string;
}) {
  const { t } = useI18n();
  return (
    <fieldset
      aria-label={t('timeline.work')}
      className="space-y-3 rounded-xl border border-stone-200 p-3 dark:border-stone-700"
    >
      <legend className="px-1 font-semibold">{t('timeline.work')}</legend>
      <p className="text-xs text-stone-600 dark:text-stone-400">{t('timeline.workHelp')}</p>
      <TextAreaField
        id={recapId}
        label={t('timeline.recap')}
        rows={3}
        maxLength={MAX_WORK_RECAP_LENGTH}
        value={work.workRecap}
        disabled={pending}
        onChange={(e) => onChange({ ...work, workRecap: e.target.value })}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
        <span>
          {t('timeline.checked', {
            done: work.workItems.filter((item) => item.done).length,
            total: work.workItems.length,
          })}
        </span>
        <button
          type="button"
          disabled={pending}
          onClick={onGenerate}
          className="min-h-11 cursor-pointer px-2 font-medium underline disabled:opacity-40"
        >
          {t('timeline.generate')}
        </button>
      </div>
      <ol className="space-y-2">
        {work.workItems.map((item, index) => (
          <li key={item.id} className="flex items-start gap-2 rounded-lg bg-stone-50 p-2 dark:bg-stone-950">
            <input
              type="checkbox"
              aria-label={t('timeline.markItem', { number: index + 1 })}
              checked={item.done}
              disabled={pending}
              className="mt-3 h-5 w-5 shrink-0 accent-green-700"
              onChange={(e) =>
                onChange({
                  ...work,
                  workItems: work.workItems.map((row) =>
                    row.id === item.id ? { ...row, done: e.target.checked } : row,
                  ),
                })
              }
            />
            <textarea
              aria-label={t('timeline.workItem', { number: index + 1 })}
              value={item.text}
              rows={2}
              maxLength={MAX_WORK_ITEM_LENGTH}
              required
              disabled={pending}
              className="min-h-12 min-w-0 flex-1 resize-y rounded-lg border border-stone-300 bg-white p-2 text-sm dark:border-stone-700 dark:bg-stone-900"
              onChange={(e) =>
                onChange({
                  ...work,
                  workItems: work.workItems.map((row) => (row.id === item.id ? { ...row, text: e.target.value } : row)),
                })
              }
            />
            <button
              type="button"
              aria-label={t('timeline.removeItem', { number: index + 1 })}
              title={t('timeline.removeItem', { number: index + 1 })}
              disabled={pending}
              className="min-h-11 min-w-11 cursor-pointer rounded-lg text-lg text-stone-600 hover:bg-stone-200 dark:text-stone-300 dark:hover:bg-stone-800"
              onClick={() => onChange({ ...work, workItems: work.workItems.filter((row) => row.id !== item.id) })}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      {!work.workItems.length && <p className="text-sm text-stone-500">{t('timeline.noItems')}</p>}
      <button
        type="button"
        disabled={pending || work.workItems.length >= MAX_WORK_ITEMS}
        className="min-h-11 cursor-pointer rounded-lg px-2 text-sm font-medium underline disabled:opacity-40"
        onClick={() =>
          onChange({ ...work, workItems: [...work.workItems, { id: crypto.randomUUID(), text: '', done: false }] })
        }
      >
        {t('timeline.addItem')}
      </button>
    </fieldset>
  );
}

export function TaskWorkPreview({ work, open = false }: { work: Partial<TaskWork>; open?: boolean }) {
  const { t } = useI18n();
  const items = work.workItems ?? [];
  if (!work.workRecap && !items.length) return null;
  return (
    <details open={open} className="rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
        {t('timeline.work')} ·{' '}
        {t('timeline.checked', { done: items.filter((item) => item.done).length, total: items.length })}
      </summary>
      <div className="space-y-3 pt-2">
        {work.workRecap && (
          <p className="text-sm break-words whitespace-pre-wrap text-stone-600 dark:text-stone-400">{work.workRecap}</p>
        )}
        <ul className="space-y-2 text-sm">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-2">
              <span aria-label={t(item.done ? 'timeline.checkedItem' : 'timeline.uncheckedItem')} className="shrink-0">
                {item.done ? '☑' : '☐'}
              </span>
              <span className={`min-w-0 break-words ${item.done ? 'text-stone-500 line-through' : ''}`}>
                {item.text}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
