import { useRef } from 'react';

import type { WorkEntry } from '@/domain/activities/workModel';
import { workStatusLabels } from '@/domain/activities/workModel';
import type { CalendarNavigation, CalendarStatus, HistoryStart } from '@/features/actual-state/types/gardenCalendar';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PlantOutcomeDetails } from './PlantOutcomeDetails';

// The first recorded activity and the mark on its day.
type History = { first?: WorkEntry; start?: HistoryStart };

type Props = {
  inspection: GardenInspection;
  /** The title of the record or activity shown. */
  title: string;
  history: History;
  status: CalendarStatus;
  navigation: CalendarNavigation;
};

/** What Actual state shows for the day, with the way back to the day, to today and to the first record. */
export function CalendarVersionCard({ inspection, title, history, status, navigation }: Props) {
  const { t } = useI18n();
  const versionHeading = useRef<HTMLHeadingElement>(null);
  const { busy, historyReady } = status;
  const { onBackToDay } = navigation;
  const { first, start } = history;
  return (
    <section
      aria-label={t('workspace.versionActions')}
      className="space-y-1 rounded-xl border border-green-200 bg-green-50 p-3 dark:border-green-800 dark:bg-green-950"
    >
      <h3 ref={versionHeading} tabIndex={-1} className="text-xs font-semibold text-green-900 dark:text-green-200">
        {t('workspace.versionActions')}
      </h3>
      <div aria-live="polite" className="space-y-1">
        <VersionSummary inspection={inspection} title={title} status={status} />
      </div>
      {onBackToDay && (
        <Button
          type="button"
          width="auto"
          disabled={busy}
          onClick={() => {
            versionHeading.current?.focus();
            onBackToDay();
          }}
        >
          {t('workspace.backToDay')}
        </Button>
      )}
      <div className="grid grid-cols-2 items-stretch gap-2 pt-2">
        {first && start ? (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            title={start.label}
            onClick={() => (first.event ? navigation.onRecord(first.event) : navigation.onDay(start.date))}
          >
            {t('workspace.historyStart')}
          </Button>
        ) : (
          <p className="self-center text-xs text-stone-600 dark:text-stone-400">
            {historyReady && t('workspace.noActivityHistory')}
          </p>
        )}
        <Button type="button" variant="secondary" disabled={busy} onClick={navigation.onToday}>
          {t('workspace.backToToday')}
        </Button>
      </div>
    </section>
  );
}

// The record or activity shown: its title, when it applies and where, or why there is none.
function VersionSummary({ inspection, title, status }: Pick<Props, 'inspection' | 'title' | 'status'>) {
  const { t } = useI18n();
  const record = inspection.kind === 'recorded' ? inspection.event : undefined;
  const task = inspection.kind === 'empty' ? undefined : inspection.task;
  if (status.reading) return <p className="text-sm">{t('workspace.readingVersion')}</p>;
  if (!record && !task)
    return <p className="text-sm">{t(status.historyReady ? 'workspace.noState' : 'workspace.versionUnavailable')}</p>;
  return (
    <>
      <p className="text-sm font-semibold break-words">
        {record?.layoutOnly ? t('workspace.layoutCheckpoint') : title}
      </p>
      <p className="text-xs">
        {versionLabel(inspection, t)}
        {inspection.kind === 'planned' &&
          ` · ${t('workspace.versionScope', { name: inspection.task.bedName ?? t('timeline.whole') })}`}
        {inspection.kind === 'planned' &&
          inspection.task.areaNumber &&
          ` · ${t('editor.areaNumber', { number: inspection.task.areaNumber })}`}
      </p>
      {record?.plantOutcome && <PlantOutcomeDetails outcome={record.plantOutcome} notes={record.notes} />}
      {!hasVersion(inspection) && <p className="text-xs">{t('workspace.activityNoVersion')}</p>}
    </>
  );
}

// When the record applies, or the state of the activity.
function versionLabel(inspection: GardenInspection, t: Translator): string | undefined {
  if (inspection.kind === 'recorded') return t('workspace.effective', { date: inspection.event.date });
  if (inspection.kind === 'seedbed') return t('draftHistory.seedbedWork');
  const task = inspection.kind === 'empty' ? undefined : inspection.task;
  if (task?.status === 'planned') return t('timeline.planned', { date: inspection.date });
  return task && t(workStatusLabels[task.status]);
}

// Whether the record or activity left a garden or seedbed version to show.
function hasVersion(inspection: GardenInspection): boolean {
  return (
    !!inspectionDocument(inspection) ||
    inspection.kind === 'seedbed' ||
    (inspection.kind === 'planned' &&
      inspection.task.activityType === 'seedbed_sowing' &&
      !!inspection.task.seedbedPlan?.length)
  );
}
