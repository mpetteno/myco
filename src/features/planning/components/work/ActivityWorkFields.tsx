import { useId, useState } from 'react';

import type { ActivityWork, WorkItem } from '@/domain/activities/activityWork';
import { MAX_WORK_ITEMS, MAX_WORK_ITEM_LENGTH, MAX_WORK_RECAP_LENGTH } from '@/domain/activities/activityWork';
import { workItemKey } from '@/domain/activities/workItems';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { Hint } from '@/shared/ui/Hint';
import { TextAreaField } from '@/shared/ui/TextAreaField';

export function ActivityWorkFields({
  work,
  busy,
  onChange,
  onGenerate,
  help,
  recapId = 'activity-work-recap',
}: {
  work: ActivityWork;
  busy: boolean;
  onChange: (work: ActivityWork) => void;
  /** Writes the work from the plan. Without it the work has no plan, and only its list is asked for: its notes say the rest. */
  onGenerate?: () => void;
  /** What becomes of the instructions as they are. */
  help?: string;
  recapId?: string;
}) {
  const { t } = useI18n();
  // Work written from a plan has no recap. A care has one, what the catalogue notes of its rule
  // (domain/calendar/careWork.ts), and so may work saved before: the field is there only for those.
  const [withRecap] = useState(work.workRecap !== '');
  const ticked = work.workItems.length > 1;
  const lineId = useId();
  const changeItem = (id: string, change: Partial<WorkItem>) =>
    onChange({ ...work, workItems: work.workItems.map((row) => (row.id === id ? { ...row, ...change } : row)) });
  return (
    <fieldset
      aria-label={t('work.title')}
      className="min-w-0 space-y-3 rounded-xl border border-stone-200 p-3 dark:border-stone-700"
    >
      <legend className="px-1 font-semibold">{t('work.title')}</legend>
      {help && <Hint>{help}</Hint>}
      {withRecap && (
        <TextAreaField
          id={recapId}
          label={t('work.recap')}
          rows={3}
          maxLength={MAX_WORK_RECAP_LENGTH}
          value={work.workRecap}
          disabled={busy}
          onChange={(event) => onChange({ ...work, workRecap: event.target.value })}
        />
      )}
      {(onGenerate || ticked) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
          <span>
            {ticked &&
              t('work.checkedCount', {
                done: work.workItems.filter((item) => item.done).length,
                total: work.workItems.length,
              })}
          </span>
          {onGenerate && (
            <button
              type="button"
              disabled={busy}
              onClick={onGenerate}
              className="min-h-11 cursor-pointer px-2 font-medium underline disabled:opacity-40"
            >
              {t('work.generate')}
            </button>
          )}
        </div>
      )}
      <ol className="space-y-2">
        {work.workItems.map((item, index) => (
          <li key={workItemKey(item.id)} className="flex items-start rounded-lg bg-stone-50 p-1 dark:bg-stone-950">
            {ticked && (
              // The box is pressed over 44 px: the kit asks for 8 px free before it and 16 px after.
              <div className="ms-2 me-4 shrink-0">
                <CheckboxField
                  label={t('work.markItem', { number: index + 1 })}
                  labelHidden
                  checked={item.done}
                  disabled={busy}
                  onChange={(event) => changeItem(item.id, { done: event.target.checked })}
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <TextAreaField
                id={`${lineId}-${workItemKey(item.id)}`}
                label={t('work.item', { number: index + 1 })}
                labelHidden
                compact
                rows={2}
                maxLength={MAX_WORK_ITEM_LENGTH}
                required
                disabled={busy}
                value={item.text}
                onChange={(event) => changeItem(item.id, { text: event.target.value })}
              />
            </div>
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
      {onGenerate && !work.workItems.length && <Hint size="sm">{t('work.noItems')}</Hint>}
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
