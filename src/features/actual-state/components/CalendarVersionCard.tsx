import { useRef } from 'react';

import { workStatusLabels } from '@/domain/calendar/calendarEntries';
import type {
  AdjacentDates,
  CalendarHistory,
  CalendarNavigation,
  CalendarPanelState,
  WholeDay,
} from '@/features/actual-state/types/gardenCalendar';
import { shownScene, plannedSowing } from '@/features/actual-state/utils/shownState';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import { activityPlaceLabel } from '@/features/calendar/utils/activityPlace';
import type { I18n, TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { formatDay } from '@/shared/units/days';

import { CalendarJumps } from './CalendarJumps';
import { PlantOutcomeDetails } from './PlantOutcomeDetails';

type Props = {
  shownState: ShownState;
  /** The title of the record or activity shown. */
  title: string;
  /** Set while the whole day is shown, with no activity of it selected. */
  wholeDay?: WholeDay;
  history: CalendarHistory;
  adjacent: AdjacentDates;
  status: CalendarPanelState;
  navigation: CalendarNavigation;
};

/** What Actual state shows for the day, with the way back to the whole day and the ways to another one. */
export function CalendarVersionCard({ shownState, title, wholeDay, history, adjacent, status, navigation }: Props) {
  const { t } = useI18n();
  const versionHeading = useRef<HTMLHeadingElement>(null);
  const { busy } = status;
  const { onBackToDay } = navigation;
  const heading = t(wholeDay ? 'workspace.dayView' : 'workspace.versionActions');
  return (
    <section
      aria-label={heading}
      className="space-y-1 rounded-xl border border-green-200 bg-green-50 p-3 dark:border-green-800 dark:bg-green-950"
    >
      <h3 ref={versionHeading} tabIndex={-1} className="text-xs font-semibold text-green-900 dark:text-green-200">
        {heading}
      </h3>
      <div aria-live="polite" className="space-y-1">
        {wholeDay && !status.reading ? (
          <DaySummary shownState={shownState} wholeDay={wholeDay} />
        ) : (
          <VersionSummary shownState={shownState} title={title} status={status} />
        )}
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
      <CalendarJumps history={history} adjacent={adjacent} status={status} navigation={navigation} />
    </section>
  );
}

// The whole day shown: its date, and how much of its work is in the garden drawn, or what it is still from.
function DaySummary({ shownState, wholeDay }: { shownState: ShownState; wholeDay: WholeDay }) {
  const { t, locale } = useI18n();
  const recorded = shownState.kind === 'recorded' ? shownState.record.date : shownState.date;
  return (
    <>
      <p className="text-sm font-semibold">{formatDay(shownState.date, locale, 'long')}</p>
      <p className="text-xs">
        {wholeDay.completed
          ? t('workspace.dayCompleted', { count: wholeDay.completed })
          : t('workspace.dayWithoutWork')}
      </p>
      {recorded < shownState.date && (
        <p className="text-xs">{t('workspace.effective', { date: formatDay(recorded, locale) })}</p>
      )}
    </>
  );
}

// The record or activity shown: its title, when it applies and where, or why there is none.
function VersionSummary({ shownState, title, status }: Pick<Props, 'shownState' | 'title' | 'status'>) {
  const { t, locale } = useI18n();
  const record = shownState.kind === 'recorded' ? shownState.record : undefined;
  const activity = shownState.kind === 'empty' ? undefined : shownState.activity;
  if (status.reading) return <p className="text-sm">{t('workspace.readingVersion')}</p>;
  if (!record && !activity) return <p className="text-sm">{t(nothingShown(status))}</p>;
  return (
    <>
      <p className="text-sm font-semibold break-words">{title}</p>
      <p className="text-xs">
        {versionLabel(shownState, { t, locale })}
        {shownState.kind === 'planned' &&
          ` · ${t('workspace.versionScope', { name: activityPlaceLabel(shownState.activity, t) })}`}
      </p>
      {record?.plantOutcome && <PlantOutcomeDetails outcome={record.plantOutcome} notes={record.notes} />}
      {!hasVersion(shownState) && <p className="text-xs">{t('workspace.activityNoVersion')}</p>}
    </>
  );
}

// Why the day shows no record: its record was not read, none stands by it, or the records were not read.
function nothingShown({ unread, historyReady }: CalendarPanelState): TranslationKey {
  if (unread) return 'workspace.stateUnread';
  return historyReady ? 'workspace.noState' : 'workspace.versionUnavailable';
}

// When the record applies, or the state of the activity.
function versionLabel(shownState: ShownState, { t, locale }: I18n): string | undefined {
  if (shownState.kind === 'recorded')
    return t('workspace.effective', { date: formatDay(shownState.record.date, locale) });
  if (shownState.kind === 'seedbed') return t('workspace.seedbedWork');
  const activity = shownState.kind === 'empty' ? undefined : shownState.activity;
  if (activity?.status === 'planned') return t('activity.plannedOn', { date: formatDay(shownState.date, locale) });
  return activity && t(workStatusLabels[activity.status]);
}

// Whether the record or activity left a garden or seedbed version to show.
function hasVersion(shownState: ShownState): boolean {
  return !!shownScene(shownState) || shownState.kind === 'seedbed' || !!plannedSowing(shownState)?.seedbedLines?.length;
}
