import { useEffect, useState } from 'react';

import type { TranslationKey } from '../../shared/i18n/i18n';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { parseDay } from '../history/gardenHistory';
import type { SeedbedEvent } from '../seedbed/recordedSeedbed';
import { SeedbedPlanPreview } from '../seedbed/SeedbedActivityFields';
import { calendarActivityTitle } from '../work-calendar/activityTitle';
import { TaskWorkPreview } from '../work-calendar/TaskWorkFields';
import type { WorkEntry } from '../work-calendar/workModel';
import { inspectionDocument } from './gardenTimeline';
import type { GardenInspection } from './gardenTimeline';
import { GreenManureCutAdvice } from './GreenManureAdvice';
import { PlantOutcomeDetails } from './PlantStatistics';
import { TimelinePreview } from './TimelinePreview';

export function phoneDate(day: string, locale: string) {
  const date = parseDay(day);
  return date ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date) : day;
}

export function PhoneActivityList({ entries, onOpen }: { entries: WorkEntry[]; onOpen: (entry: WorkEntry) => void }) {
  const { t, locale } = useI18n();
  return (
    <ul className="space-y-2">
      {entries.map((entry) => (
        <li key={entry.id}>
          <button
            type="button"
            onClick={() => onOpen(entry)}
            className="flex min-h-12 w-full min-w-0 cursor-pointer items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 dark:border-stone-700 dark:bg-stone-900 dark:focus-visible:outline-green-400"
          >
            <span className="min-w-0 space-y-1">
              <strong className="block leading-snug break-words">{entry.title}</strong>
              <span className="block text-sm break-words text-stone-600 dark:text-stone-300">
                {phoneDate(entry.date, locale)} ·{' '}
                {entry.bedName ?? (entry.bedId ? t('calendar.recordedBed') : t('timeline.whole'))}
                {entry.task?.areaNumber && ` · ${t('editor.areaNumber', { number: entry.task.areaNumber })}`}
              </span>
            </span>
            <span aria-hidden="true" className="shrink-0 text-lg text-green-800 dark:text-green-400">
              ›
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PhoneAgenda({
  entries,
  today,
  completed,
  onFilter,
  onOpen,
}: {
  entries: WorkEntry[];
  today: string;
  completed: boolean;
  onFilter: (completed: boolean) => void;
  onOpen: (entry: WorkEntry) => void;
}) {
  const { t } = useI18n();
  const groups: { title: TranslationKey; items: WorkEntry[] }[] = completed
    ? [{ title: 'timeline.completed', items: entries.filter((entry) => entry.status === 'completed').reverse() }]
    : [
        { title: 'timeline.overdue', items: entries.filter((entry) => entry.status === 'overdue') },
        {
          title: 'timeline.today',
          items: entries.filter((entry) => entry.status === 'planned' && entry.date === today),
        },
        { title: 'phone.upcoming', items: entries.filter((entry) => entry.status === 'planned' && entry.date > today) },
      ];
  return (
    <div className="space-y-5">
      <div role="group" aria-label={t('workspace.activityStatus')} className="grid grid-cols-2 gap-2">
        <Button variant="secondary" aria-pressed={!completed} onClick={() => onFilter(false)}>
          {t('phone.activeWork')}
        </Button>
        <Button variant="secondary" aria-pressed={completed} onClick={() => onFilter(true)}>
          {t('timeline.completed')}
        </Button>
      </div>
      {groups.every((group) => !group.items.length) && (
        <p className="text-sm">{t(completed ? 'phone.noCompletedWork' : 'phone.noActiveWork')}</p>
      )}
      {groups.map(
        ({ title, items }) =>
          items.length > 0 && (
            <section key={title} className="space-y-2">
              {!completed && <h2 className="font-semibold">{t(title)}</h2>}
              <PhoneActivityList entries={items} onOpen={onOpen} />
            </section>
          ),
      )}
    </div>
  );
}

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
  seedbedEvents?: SeedbedEvent[];
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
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
  const status =
    task?.status === 'cancelled'
      ? 'timeline.cancelled'
      : task?.status === 'completed' || entry.status === 'completed'
        ? 'timeline.completed'
        : entry.status === 'overdue'
          ? 'timeline.overdue'
          : 'calendar.statusPlanned';
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-green-800 dark:text-green-400">
          {t(status)} · {t(`timeline.${entry.activityType}`)}
        </p>
        <h2 className="text-2xl leading-tight font-semibold break-words">
          {task && task.title !== entry.task?.title
            ? calendarActivityTitle(task, task.title, t, display.plant)
            : entry.title}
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
            <p className="text-sm text-stone-600 dark:text-stone-300">{t('phone.noInstructions')}</p>
          )}
        </section>
      )}
      {completedNotes && completedNotes !== notes && (
        <section className="space-y-2">
          <h3 className="font-semibold">{t('timeline.completed')}</h3>
          <p className="text-sm break-words whitespace-pre-wrap">{completedNotes}</p>
        </section>
      )}
      {entry.historyRemoved ? (
        <p className="text-sm">{t('workspace.historyRemoved')}</p>
      ) : !loaded && detail?.entry !== entry ? (
        <p role="status" className="text-sm">
          {t('workspace.readingVersion')}
        </p>
      ) : !inspection ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm">
            {t('phone.loadActivityFailed')}
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setDetail(undefined);
              setRetry((value) => value + 1);
            }}
          >
            {t('translation.retry')}
          </Button>
        </div>
      ) : null}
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
