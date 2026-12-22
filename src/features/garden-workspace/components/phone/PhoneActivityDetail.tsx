import { useState, useEffect } from 'react';

import { activityTypeLabels } from '@/domain/activities/activities';
import type { CalendarEntry, WorkStatus } from '@/domain/calendar/calendarEntries';
import { workStatusLabels } from '@/domain/calendar/calendarEntries';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { PlantOutcomeDetails } from '@/features/actual-state/components/PlantOutcomeDetails';
import { TimelinePreview } from '@/features/actual-state/components/TimelinePreview';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import { ActivityWorkPreview } from '@/features/calendar/components/ActivityWorkPreview';
import { activityPlaceLabel } from '@/features/calendar/utils/activityPlace';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { SeedbedLinesPreview } from '@/features/seedbed/components/SeedbedLinesPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { formatDay } from '@/shared/units/days';

import { PhoneRetry } from './PhoneRetry';

type LoadState = 'removed' | 'reading' | 'failed' | 'ready';

export function PhoneActivityDetail({
  entry,
  load,
  loaded,
  onRecord,
  recordPending,
  seedbedEvents,
}: {
  entry: CalendarEntry;
  load?: (entry: CalendarEntry) => Promise<GardenInspection>;
  loaded?: GardenInspection;
  onRecord: (inspection: GardenInspection) => void;
  recordPending: boolean;
  seedbedEvents?: readonly SeedbedEvent[];
}) {
  const { t, locale } = useI18n();
  const [detail, setDetail] = useState<{ entry: CalendarEntry; value?: GardenInspection }>();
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
  const activity = inspection && inspection.kind !== 'empty' ? inspection.activity : undefined;
  const work = activity ?? entry.activity;
  const outcome = inspection?.kind === 'recorded' ? inspection.record.plantOutcome : entry.record?.plantOutcome;
  const canRecord = inspection?.kind === 'planned' && activity?.status === 'planned' && !entry.historyRemoved;
  const seedbedLines =
    inspection?.kind === 'planned' &&
    activity?.seedbedLines?.length &&
    (activity.activityType === 'seedbed_sowing' || activity.activityType === 'transplant')
      ? ({ lines: activity.seedbedLines, type: activity.activityType } as const)
      : undefined;
  const canPreview = !!inspection && (inspection.kind === 'seedbed' || !!inspectionDocument(inspection));
  const notes = work?.notes || entry.notes;
  const completedNotes = work?.status === 'completed' ? work.completedNotes || entry.notes : undefined;
  const status = detailStatus(activity?.status, entry.status);
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-green-800 dark:text-green-400">
          {t(workStatusLabels[status])} · {t(activityTypeLabels[entry.activityType])}
        </p>
        <h2 className="text-2xl leading-tight font-semibold break-words">
          {activity && activity.title !== entry.activity?.title ? activity.title : entry.title}
        </h2>
        <p className="text-sm break-words text-stone-700 dark:text-stone-300">
          {formatDay(inspection?.date ?? entry.date, locale)} ·{' '}
          {activityPlaceLabel(
            { bedName: work?.bedName ?? entry.bedName, bedId: entry.bedId, areaNumber: work?.areaNumber },
            t,
          )}
        </p>
      </div>
      {outcome ? (
        <PlantOutcomeDetails outcome={outcome} notes={notes} showDate={false} />
      ) : (
        <section className="space-y-3">
          <h3 className="font-semibold">{t('phone.instructions')}</h3>
          {notes && <p className="text-sm break-words whitespace-pre-wrap">{notes}</p>}
          {work && <ActivityWorkPreview work={work} open />}
          {seedbedLines && <SeedbedLinesPreview {...seedbedLines} />}
          {activity?.greenManureCut && activity.status === 'planned' && (
            <GreenManureCutAdvice
              profile={activity.greenManureCut.profile}
              sowingDate={activity.greenManureSownOn ?? ''}
              cutDate={activity.plannedDate}
              nextCropDate={activity.greenManureCut.nextCropDate}
            />
          )}
          {!notes && !work?.workRecap && !work?.workItems?.length && !seedbedLines && !activity?.greenManureCut && (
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

// What an activity row shows: the loaded activity when it is closed, else the calendar entry when it is late or done.
function detailStatus(activityStatus: WorkStatus | undefined, entryStatus: WorkStatus): WorkStatus {
  if (activityStatus === 'cancelled' || activityStatus === 'completed') return activityStatus;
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
  return <PhoneRetry message="phone.loadActivityFailed" onRetry={onRetry} />;
}
