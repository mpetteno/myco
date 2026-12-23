import type { ActivityWork } from '@/domain/activities/activityWork';
import { MAX_WORK_ITEMS, MAX_WORK_ITEM_LENGTH, MAX_WORK_RECAP_LENGTH } from '@/domain/activities/activityWork';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { fieldBox } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { TextAreaField } from '@/shared/ui/TextAreaField';

export function ActivityWorkFields({
  work,
  busy,
  onChange,
  onGenerate,
  recapId = 'activity-work-recap',
}: {
  work: ActivityWork;
  busy: boolean;
  onChange: (work: ActivityWork) => void;
  onGenerate: () => void;
  recapId?: string;
}) {
  const { t } = useI18n();
  return (
    <fieldset
      aria-label={t('work.title')}
      className="min-w-0 space-y-3 rounded-xl border border-stone-200 p-3 dark:border-stone-700"
    >
      <legend className="px-1 font-semibold">{t('work.title')}</legend>
      <Hint>{t('work.help')}</Hint>
      <TextAreaField
        id={recapId}
        label={t('work.recap')}
        rows={3}
        maxLength={MAX_WORK_RECAP_LENGTH}
        value={work.workRecap}
        disabled={busy}
        onChange={(event) => onChange({ ...work, workRecap: event.target.value })}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
        <span>
          {t('work.checkedCount', {
            done: work.workItems.filter((item) => item.done).length,
            total: work.workItems.length,
          })}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={onGenerate}
          className="min-h-11 cursor-pointer px-2 font-medium underline disabled:opacity-40"
        >
          {t('work.generate')}
        </button>
      </div>
      <ol className="space-y-2">
        {work.workItems.map((item, index) => (
          <li key={item.id} className="flex items-start rounded-lg bg-stone-50 p-1 dark:bg-stone-950">
            {/* The room around the box ticks it too: a finger needs 44 px. */}
            <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
              <input
                type="checkbox"
                aria-label={t('work.markItem', { number: index + 1 })}
                checked={item.done}
                disabled={busy}
                className="h-5 w-5 accent-green-700"
                onChange={(event) =>
                  onChange({
                    ...work,
                    workItems: work.workItems.map((row) =>
                      row.id === item.id ? { ...row, done: event.target.checked } : row,
                    ),
                  })
                }
              />
            </label>
            <textarea
              aria-label={t('work.item', { number: index + 1 })}
              value={item.text}
              rows={2}
              maxLength={MAX_WORK_ITEM_LENGTH}
              required
              disabled={busy}
              className={`min-h-12 min-w-0 flex-1 resize-y px-2 ${fieldBox}`}
              onChange={(event) =>
                onChange({
                  ...work,
                  workItems: work.workItems.map((row) =>
                    row.id === item.id ? { ...row, text: event.target.value } : row,
                  ),
                })
              }
            />
            <button
              type="button"
              aria-label={t('work.removeItem', { number: index + 1 })}
              title={t('work.removeItem', { number: index + 1 })}
              disabled={busy}
              className="min-h-11 min-w-11 cursor-pointer rounded-lg text-lg text-stone-600 hover:bg-stone-200 dark:text-stone-300 dark:hover:bg-stone-800"
              onClick={() => onChange({ ...work, workItems: work.workItems.filter((row) => row.id !== item.id) })}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      {!work.workItems.length && <Hint size="sm">{t('work.noItems')}</Hint>}
      <button
        type="button"
        disabled={busy || work.workItems.length >= MAX_WORK_ITEMS}
        className="min-h-11 cursor-pointer rounded-lg px-2 text-sm font-medium underline disabled:opacity-40"
        onClick={() =>
          onChange({ ...work, workItems: [...work.workItems, { id: crypto.randomUUID(), text: '', done: false }] })
        }
      >
        {t('work.addItem')}
      </button>
    </fieldset>
  );
}
