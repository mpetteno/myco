import { activityTypeLabels, workStatusLabels } from '@/domain/activities/workModel';
import type { WorkEntry, WorkStatus } from '@/domain/activities/workModel';
import { TaskWorkPreview } from '@/features/planning/components/work/TaskWorkPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { faintText, warningText } from '@/shared/ui/classNames';

type Props = {
  entry: WorkEntry;
  gardenName: (id: string) => string;
  loading: boolean;
  disabled: boolean;
  onOpen: (entry: WorkEntry) => void;
};

// The colour of the status line.
const statusClasses = {
  overdue: 'text-red-700 dark:text-red-300',
  completed: 'text-green-800 dark:text-green-300',
  planned: warningText,
  cancelled: 'text-stone-500',
} satisfies Record<WorkStatus, string>;

export function WorkEntryCard({ entry, gardenName, loading, disabled, onOpen }: Props) {
  const { t } = useI18n();
  return (
    <li className="min-w-0 space-y-2 rounded-xl border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-900">
      <h3 className="font-semibold break-words">{entry.title}</h3>
      <p className={`font-medium ${statusClasses[entry.status]}`}>
        {t(workStatusLabels[entry.status])} · {entry.date} · {t(activityTypeLabels[entry.activityType])}
        {(entry.event?.eventVersion ?? 1) > 1 && ` · ${t('calendar.corrected')}`}
      </p>
      <p className="break-words">
        {gardenName(entry.gardenId)} ·{' '}
        {entry.bedName ?? (entry.bedId ? t('calendar.recordedBed') : t('timeline.whole'))}
        {entry.task?.areaNumber && ` · ${t('editor.areaNumber', { number: entry.task.areaNumber })}`}
      </p>
      {entry.status === 'completed' && entry.plannedDate && (
        <p className={faintText}>{t('calendar.plannedFor', { date: entry.plannedDate })}</p>
      )}
      {entry.notes && <p className="break-words whitespace-pre-wrap">{entry.notes}</p>}
      {entry.task && <TaskWorkPreview work={entry.task} />}
      {entry.historyRemoved && !loading && <p className={faintText}>{t('calendar.removedHistory')}</p>}
      {(entry.event || (entry.task && !entry.historyRemoved)) && (
        <Button variant="secondary" disabled={disabled} onClick={() => onOpen(entry)}>
          {t(entry.event ? 'calendar.openHistory' : 'calendar.openActivity')}
        </Button>
      )}
    </li>
  );
}
