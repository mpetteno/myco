import { useState, useEffect } from 'react';

import { activityTypeLabels } from '@/domain/activities/activities';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import type { CalendarEntry, WorkStatus } from '@/domain/calendar/calendarEntries';
import { workStatusLabels } from '@/domain/calendar/calendarEntries';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { PlantOutcomeDetails } from '@/features/actual-state/components/PlantOutcomeDetails';
import { ShownStatePreview } from '@/features/actual-state/components/ShownStatePreview';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import { deletable, shownScene, undoable } from '@/features/actual-state/utils/shownState';
import { ActivityWorkPreview } from '@/features/calendar/components/ActivityWorkPreview';
import { WorkAmendments } from '@/features/calendar/components/WorkAmendments';
import { activityPlaceLabel } from '@/features/calendar/utils/activityPlace';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { EntryPhotos } from '@/features/records/components/EntryPhotos';
import { SeedbedLinesPreview } from '@/features/seedbed/components/SeedbedLinesPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { StatusText } from '@/shared/ui/StatusText';
import { formatDay } from '@/shared/units/days';

import { PhoneRetry } from './PhoneRetry';

const loadStates = ['removed', 'reading', 'failed', 'ready'] as const;
type LoadState = (typeof loadStates)[number];

export function PhoneActivityDetail({
  entry,
  load,
  loaded,
  onRecord,
  onUndo,
  onDelete,
  recordPending,
  seedbedEvents,
}: {
  entry: CalendarEntry;
  load?: (entry: CalendarEntry) => Promise<ShownState>;
  loaded?: ShownState;
  onRecord: (shownState: ShownState) => void;
  /** Asks before the activity, once done, is undone. Without it the screen offers no undo of its own. */
  onUndo?: (shownState: ShownState) => void;
  /** Asks before the activity, still planned or cancelled, is deleted. Without it the screen offers no deletion of its own. */
  onDelete?: (shownState: ShownState) => void;
  recordPending: boolean;
  seedbedEvents?: readonly SeedbedEvent[];
}) {
  const { t, locale } = useI18n();
  const [detail, setDetail] = useState<{ entry: CalendarEntry; value?: ShownState }>();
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

  const shownState = loaded ?? (detail?.entry === entry ? detail.value : undefined);
  const activity = shownState && shownState.kind !== 'empty' ? shownState.activity : undefined;
  const work = activity ?? entry.activity;
  const outcome = shownState?.kind === 'recorded' ? shownState.record.plantOutcome : entry.record?.plantOutcome;
  const canRecord = shownState?.kind === 'planned' && activity?.status === 'planned' && !entry.historyRemoved;
  const seedbedLines =
    shownState?.kind === 'planned' &&
    activity?.seedbedLines?.length &&
    (activity.activityType === 'seedbed_sowing' || activity.activityType === 'transplant')
      ? ({ lines: activity.seedbedLines, type: activity.activityType } as const)
      : undefined;
  const canPreview = !!shownState && (shownState.kind === 'seedbed' || !!shownScene(shownState));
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
          {activity && activity.title !== entry.activity?.title
            ? withAreaNumbers(activity.title, activity.areaNumbers)
            : entry.title}
        </h2>
        <p className="text-sm break-words text-stone-700 dark:text-stone-300">
          {formatDay(shownState?.date ?? entry.date, locale)} ·{' '}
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
          {work && <WorkAmendments activity={work} disabled={recordPending} />}
          {seedbedLines && <SeedbedLinesPreview {...seedbedLines} />}
          {activity?.greenManureCut && activity.status === 'planned' && (
            <GreenManureCutAdvice
              profile={activity.greenManureCut.profile}
              sowingDate={activity.greenManureSownOn ?? ''}
              cutDate={activity.plannedDate}
              nextCropDate={activity.greenManureCut.nextCropDate}
            />
          )}
          {!notes &&
            !work?.workRecap &&
            !work?.workItems?.length &&
            !work?.amendments?.length &&
            !seedbedLines &&
            !activity?.greenManureCut && <p className={`text-sm ${subduedText}`}>{t('phone.noInstructions')}</p>}
        </section>
      )}
      {completedNotes && completedNotes !== notes && (
        <section className="space-y-2">
          <h3 className="font-semibold">{t('activity.status.completed')}</h3>
          <p className="text-sm break-words whitespace-pre-wrap">{completedNotes}</p>
        </section>
      )}
      <EntryPhotos entry={entry} disabled={recordPending} />
      <DetailLoadState
        state={loadState({ removed: !!entry.historyRemoved, reading: !loaded && detail?.entry !== entry, shownState })}
        onRetry={() => {
          setDetail(undefined);
          setRetry((value) => value + 1);
        }}
      />
      {canRecord && (
        <Button disabled={recordPending} onClick={() => onRecord(shownState)}>
          {t('activity.recordDone')}
        </Button>
      )}
      {canPreview && (
        <>
          <Button variant="secondary" aria-expanded={preview} onClick={() => setPreview(!preview)}>
            {t('workspace.preview')}
          </Button>
          {preview && (
            <div className="flex h-96 min-w-0 overflow-hidden rounded-xl border border-stone-200 dark:border-stone-700">
              <ShownStatePreview shownState={shownState} bedId={entry.bedId} seedbedEvents={seedbedEvents} />
            </div>
          )}
        </>
      )}
      {onUndo && shownState && undoable(shownState) && (
        <Button variant="danger" disabled={recordPending} onClick={() => onUndo(shownState)}>
          {t('activity.undo')}
        </Button>
      )}
      {onDelete && shownState && deletable(shownState) && (
        <Button variant="danger" disabled={recordPending} onClick={() => onDelete(shownState)}>
          {t('activity.delete')}
        </Button>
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
  shownState,
}: {
  removed: boolean;
  reading: boolean;
  shownState: ShownState | undefined;
}): LoadState {
  if (removed) return 'removed';
  if (reading) return 'reading';
  return shownState ? 'ready' : 'failed';
}

// The line under the instructions while the activity's garden state is read, or when it cannot be.
function DetailLoadState({ state, onRetry }: { state: LoadState; onRetry: () => void }) {
  const { t } = useI18n();
  if (state === 'removed') return <p className="text-sm">{t('record.linkRemoved')}</p>;
  if (state === 'reading') return <StatusText>{t('workspace.readingVersion')}</StatusText>;
  if (state === 'ready') return null;
  return <PhoneRetry message="phone.loadActivityFailed" onRetry={onRetry} />;
}
