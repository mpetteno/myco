import { useRef } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { workStatusLabels } from '@/domain/calendar/calendarEntries';
import type {
  CalendarNavigation,
  CalendarPanelState,
  HistoryStart,
} from '@/features/actual-state/types/gardenCalendar';
import { shownScene, plannedSowing } from '@/features/actual-state/utils/shownState';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import type { I18n } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { formatDay } from '@/shared/units/days';

import { PlantOutcomeDetails } from './PlantOutcomeDetails';

// The first recorded activity and the mark on its day.
type History = { first?: CalendarEntry; start?: HistoryStart };

type Props = {
  shownState: ShownState;
  /** The title of the record or activity shown. */
  title: string;
  history: History;
  status: CalendarPanelState;
  navigation: CalendarNavigation;
};

/** What Actual state shows for the day, with the way back to the day, to today and to the first record. */
export function CalendarVersionCard({ shownState, title, history, status, navigation }: Props) {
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
        <VersionSummary shownState={shownState} title={title} status={status} />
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
            onClick={() => (first.record ? navigation.onRecord(first.record) : navigation.onDay(start.date))}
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
function VersionSummary({ shownState, title, status }: Pick<Props, 'shownState' | 'title' | 'status'>) {
  const { t, locale } = useI18n();
  const record = shownState.kind === 'recorded' ? shownState.record : undefined;
  const activity = shownState.kind === 'empty' ? undefined : shownState.activity;
  if (status.reading) return <p className="text-sm">{t('workspace.readingVersion')}</p>;
  if (!record && !activity)
    return <p className="text-sm">{t(status.historyReady ? 'workspace.noState' : 'workspace.versionUnavailable')}</p>;
  return (
    <>
      <p className="text-sm font-semibold break-words">
        {record?.layoutOnly ? t('workspace.layoutCheckpoint') : title}
      </p>
      <p className="text-xs">
        {versionLabel(shownState, { t, locale })}
        {shownState.kind === 'planned' &&
          ` · ${t('workspace.versionScope', { name: shownState.activity.bedName ?? t('activity.wholeGarden') })}`}
        {shownState.kind === 'planned' &&
          shownState.activity.areaNumber &&
          ` · ${t('editor.areaNumber', { number: shownState.activity.areaNumber })}`}
      </p>
      {record?.plantOutcome && <PlantOutcomeDetails outcome={record.plantOutcome} notes={record.notes} />}
      {!hasVersion(shownState) && <p className="text-xs">{t('workspace.activityNoVersion')}</p>}
    </>
  );
}

// When the record applies, or the state of the activity.
function versionLabel(shownState: ShownState, { t, locale }: I18n): string | undefined {
  if (shownState.kind === 'recorded')
    return t('workspace.effective', { date: formatDay(shownState.record.date, locale) });
  if (shownState.kind === 'seedbed') return t('draftHistory.seedbedWork');
  const activity = shownState.kind === 'empty' ? undefined : shownState.activity;
  if (activity?.status === 'planned') return t('activity.plannedOn', { date: formatDay(shownState.date, locale) });
  return activity && t(workStatusLabels[activity.status]);
}

// Whether the record or activity left a garden or seedbed version to show.
function hasVersion(shownState: ShownState): boolean {
  return !!shownScene(shownState) || shownState.kind === 'seedbed' || !!plannedSowing(shownState)?.seedbedLines?.length;
}
