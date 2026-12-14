import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { TaskWorkPreview } from '@/features/planning/components/work/TaskWorkPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function CompletedWork({
  task,
  date,
}: {
  task: Extract<GardenInspection, { kind: 'work' }>['task'];
  date: string;
}) {
  const { t } = useI18n();
  return (
    <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      <h2 className="font-semibold">{task.title}</h2>
      <p className="text-sm">
        {t('timeline.recorded', { date })} · {task.bedName ?? t('timeline.whole')}
        {task.areaNumber && ` · ${t('editor.areaNumber', { number: task.areaNumber })}`}
      </p>
      {task.completedNotes && <p className="text-sm break-words whitespace-pre-wrap">{task.completedNotes}</p>}
      <TaskWorkPreview work={task} />
    </section>
  );
}
