import { useState, useEffect } from 'react';

import type { WorkEntry, WorkStatus } from '@/domain/activities/workModel';
import { workStatusLabels, activityTypeLabels } from '@/domain/activities/workModel';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { PlantOutcomeDetails } from '@/features/actual-state/components/PlantOutcomeDetails';
import { TimelinePreview } from '@/features/actual-state/components/TimelinePreview';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import { phoneDate } from '@/features/garden-workspace/utils/phoneDate';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { TaskWorkPreview } from '@/features/planning/components/work/TaskWorkPreview';
import { SeedbedPlanPreview } from '@/features/seedbed/components/SeedbedPlanPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';

type LoadState = 'removed' | 'reading' | 'failed' | 'ready';

export function PhoneActivityDetail({
  entry,
  load,
  loaded,
  onRecord,
  recordPending,
  seedbedEvents,
}: {
  entry: WorkEntry;
  load?: (entry: WorkEntry) => Promise<GardenInspection>;
  loaded?: GardenInspection;
  onRecord: (inspection: GardenInspection) => void;
  recordPending: boolean;
  seedbedEvents?: readonly SeedbedEvent[];
}) {
  const { t, locale } = useI18n();
  const [detail, setDetail] = useState<{ entry: WorkEntry; value?: GardenInspection }>();
  const [retry, setRetry] = useState(0);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    let active = true;
    if (load && !loaded && !entry.historyRemoved)
      void load(entry).then(
        (value) => {
          if (active) setDetail({ entry, value });
        },
        () => {
          if (active) setDetail({ entry });
        },
      );
    return () => {
      active = false;
    };
  }, [entry, load, loaded, retry]);

  const inspection = loaded ?? (detail?.entry === entry ? detail.value : undefined);
  const task = inspection && inspection.kind !== 'empty' ? inspection.task : undefined;
  const work = task ?? entry.task;
  const outcome = inspection?.kind === 'recorded' ? inspection.event.plantOutcome : entry.event?.plantOutcome;
  const canRecord = inspection?.kind === 'planned' && task?.status === 'planned' && !entry.historyRemoved;
  const seedbedPlan =
    inspection?.kind === 'planned' &&
    task?.seedbedPlan?.length &&
    (task.activityType === 'seedbed_sowing' || task.activityType === 'transplant')
      ? ({ lines: task.seedbedPlan, type: task.activityType } as const)
      : undefined;
  const canPreview = !!inspection && (inspection.kind === 'seedbed' || !!inspectionDocument(inspection));
  const notes = work?.notes || entry.notes;
  const completedNotes = work?.status === 'completed' ? work.completedNotes || entry.notes : undefined;
  const status = detailStatus(task?.status, entry.status);
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-green-800 dark:text-green-400">
          {t(workStatusLabels[status])} · {t(activityTypeLabels[entry.activityType])}
        </p>
        <h2 className="text-2xl leading-tight font-semibold break-words">
          {task && task.title !== entry.task?.title ? task.title : entry.title}
        </h2>
        <p className="text-sm break-words text-stone-700 dark:text-stone-300">
          {phoneDate(inspection?.date ?? entry.date, locale)} ·{' '}
          {work?.bedName ?? entry.bedName ?? (entry.bedId ? t('calendar.recordedBed') : t('timeline.whole'))}
          {work?.areaNumber && ` · ${t('editor.areaNumber', { number: work.areaNumber })}`}
        </p>
      </div>
      {outcome ? (
        <PlantOutcomeDetails outcome={outcome} notes={notes} showDate={false} />
      ) : (
        <section className="space-y-3">
          <h3 className="font-semibold">{t('phone.instructions')}</h3>
          {notes && <p className="text-sm break-words whitespace-pre-wrap">{notes}</p>}
          {work && <TaskWorkPreview work={work} open />}
          {seedbedPlan && <SeedbedPlanPreview {...seedbedPlan} />}
          {task?.greenManureCut && task.status === 'planned' && (
            <GreenManureCutAdvice
              profile={task.greenManureCut.profile}
              sowingDate={task.greenManureSownOn ?? ''}
              cutDate={task.plannedDate}
              nextCropDate={task.greenManureCut.nextCropDate}
            />
          )}
          {!notes && !work?.workRecap && !work?.workItems?.length && !seedbedPlan && !task?.greenManureCut && (
            <p className={`text-sm ${subduedText}`}>{t('phone.noInstructions')}</p>
          )}
        </section>
      )}
      {completedNotes && completedNotes !== notes && (
        <section className="space-y-2">
          <h3 className="font-semibold">{t('timeline.completed')}</h3>
          <p className="text-sm break-words whitespace-pre-wrap">{completedNotes}</p>
        </section>
      )}
      <DetailLoadState
        state={loadState({ removed: !!entry.historyRemoved, reading: !loaded && detail?.entry !== entry, inspection })}
        onRetry={() => {
          setDetail(undefined);
          setRetry((value) => value + 1);
        }}
      />
      {canRecord && (
        <Button disabled={recordPending} onClick={() => onRecord(inspection)}>
          {t('timeline.done')}
        </Button>
      )}
      {canPreview && (
        <>
          <Button variant="secondary" aria-expanded={preview} onClick={() => setPreview(!preview)}>
            {t('workspace.preview')}
          </Button>
          {preview && (
            <div className="flex h-96 min-w-0 overflow-hidden rounded-xl border border-stone-200 dark:border-stone-700">
              <TimelinePreview inspection={inspection} bedId={entry.bedId} seedbedEvents={seedbedEvents} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

// What a task row shows: the loaded task when it is closed, else the calendar entry when it is late or done.
function detailStatus(taskStatus: WorkStatus | undefined, entryStatus: WorkStatus): WorkStatus {
  if (taskStatus === 'cancelled' || taskStatus === 'completed') return taskStatus;
  if (entryStatus === 'completed' || entryStatus === 'overdue') return entryStatus;
  return 'planned';
}

function loadState({
  removed,
  reading,
  inspection,
}: {
  removed: boolean;
  reading: boolean;
  inspection: GardenInspection | undefined;
}): LoadState {
  if (removed) return 'removed';
  if (reading) return 'reading';
  return inspection ? 'ready' : 'failed';
}

// The line under the instructions while the activity's garden state is read, or when it cannot be.
function DetailLoadState({ state, onRetry }: { state: LoadState; onRetry: () => void }) {
  const { t } = useI18n();
  if (state === 'removed') return <p className="text-sm">{t('workspace.historyRemoved')}</p>;
  if (state === 'reading')
    return (
      <p role="status" className="text-sm">
        {t('workspace.readingVersion')}
      </p>
    );
  if (state === 'ready') return null;
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm">
        {t('phone.loadActivityFailed')}
      </p>
      <Button type="button" variant="secondary" onClick={onRetry}>
        {t('translation.retry')}
      </Button>
    </div>
  );
}
