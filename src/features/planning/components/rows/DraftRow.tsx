import { activityKey } from '@/domain/activities/activityProposals';
import { isPreparationActivity } from '@/domain/activities/activityTitle';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import { rowProposal } from '@/domain/activities/draftActivities';
import { activityCrops, plantingActivity } from '@/domain/activities/draftActivityTiming';
import { greenManureArea } from '@/domain/activities/greenManurePlan';
import { transplantReadiness } from '@/domain/activities/transplantReadiness';
import { isRecommendedDay } from '@/domain/advice/activityTiming';
import { areaKey } from '@/domain/layout/areaPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CalendarLimits } from '@/features/planning/components/timing/ActivityCalendar';
import { ActivityDateAdvice } from '@/features/planning/components/timing/ActivityDateAdvice';
import { ActivityReadiness } from '@/features/planning/components/timing/ActivityReadiness';
import { SowingWindowAdvice } from '@/features/planning/components/timing/SowingWindowAdvice';
import { GreenManureCutAdvice } from '@/features/planning/components/work/GreenManureCutAdvice';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import type { DraftPlanner } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { formatDayRange, parseDay } from '@/shared/units/days';

import { DraftRowActions } from './DraftRowActions';
import { DraftRowDetails } from './DraftRowDetails';
import { DraftRowNextCrop } from './DraftRowNextCrop';
import { DraftRowScope } from './DraftRowScope';
import { DraftRowSeedCounts } from './DraftRowSeedCounts';
import { GreenManureSowing } from './GreenManureSowing';
import { PlantingMethodButtons } from './PlantingMethodButtons';
import { PreparationAmendments } from './PreparationAmendments';

type Props = {
  row: DraftActivity;
  /** The row sits under a sowing card, whose calendar already shows and sets its date. */
  sharedSowingCalendar?: boolean;
};

/** The form of one activity that is not on the calendar yet. */
export function DraftRow({ row, sharedSowingCalendar = false }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const {
    review,
    garden,
    today,
    seedbedEvents,
    reference,
    amendmentCatalogue,
    amendmentHistory,
    disabled,
    hasRemovals,
    invalidRows,
    amendmentScopes,
    amendmentTransplants,
    timingFor,
    sowingDateForCut,
    transplantPlans,
    windowsBySowing,
    scopedTransplantOptions,
    transplantTimingActivity,
    positionPlans,
  } = usePlannerView();
  const { changeRow } = usePlannerActions();
  const activity = rowProposal(row);
  const amendmentScope = amendmentScopes.get(row.id);
  const greenArea = greenManureArea(garden, activity);
  const isPlanting = !!plantingActivity(activity);
  const transplant = transplantPlans.get(row.id);
  const batches = transplant?.batches ?? [];
  const sowingWindows = [...(windowsBySowing.get(row.id)?.values() ?? [])];
  const timing = timingFor(row);
  const readiness = transplantReadiness(batches);
  const outdoorsOn = transplant?.date;
  const outsideReadiness =
    !!outdoorsOn && !!readiness?.windows.some((window) => outdoorsOn < window.start || outdoorsOn > window.end);
  const outsideTiming = !!row.plannedDate && !!timing?.recommended.length && !isRecommendedDay(timing, row.plannedDate);
  const crops = row.proposal && isPlanting ? [...new Set(activityCrops(garden, activity).map(display.crop))] : [];
  const overview = rowOverview(row, crops);
  const limits = calendarLimits(row, sowingDateForCut, t('greenManure.cutDate'));
  return (
    <fieldset
      key={row.id}
      id={row.id}
      tabIndex={-1}
      disabled={disabled}
      className="@container/activity-card min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-950"
    >
      <legend className="px-1 text-sm font-semibold">
        {row.proposal || row.title ? row.title : t('activity.typeLabel')}
      </legend>
      {activity.type === 'planting' &&
        row.areaId &&
        activity.changes?.some((change) => change.facet === 'crop' && change.after) &&
        scopedTransplantOptions(activity).length > 0 && (
          <PlantingMethodButtons scope={activity} method="direct" disabled={hasRemovals} />
        )}
      <RowLead row={row} overview={overview} sowingDateForCut={sowingDateForCut} />
      {row.activityType === 'transplant' && row.areaId && !positionPlans.has(row.id) && (
        <p className={warningText}>{t('planning.fixTransplantArea')}</p>
      )}
      {!!sowingWindows.length && <SowingWindowAdvice windows={sowingWindows} showTransplantDate />}
      {greenArea && (
        <GreenManureSowing
          area={greenArea}
          plan={row.greenManureDraft}
          hasRegionalWindow={!!timing?.regional}
          onProfile={(profile) => {
            changeRow(row.id, {
              greenManureDraft: profile ? { cutDate: '', ...row.greenManureDraft, profile } : undefined,
            });
          }}
        />
      )}
      {timing?.recommended[0] && isPreparationActivity(row.activityType) && (
        <p className="text-sm">
          {t('planning.preparationWindow', {
            range: formatDayRange(timing.recommended[0].start, timing.recommended[0].end, locale),
          })}
        </p>
      )}
      {!sharedSowingCalendar && (
        <ActivityDateAdvice
          key={activityKey(activity)}
          timing={timing}
          date={row.plannedDate}
          today={today}
          constraint={sowingWindows.length ? 'seedbed_sowing' : undefined}
          outside={outsideReadiness || outsideTiming}
          calendar={limits}
          missingDate={invalidRows.has(row.id) && !parseDay(row.plannedDate)}
          onDate={(plannedDate) => changeRow(row.id, { plannedDate })}
        />
      )}
      {sharedSowingCalendar && invalidRows.has(row.id) && !parseDay(row.plannedDate) && (
        <ErrorText role="alert">{t('planning.calendarDateRequired')}</ErrorText>
      )}
      {isPlanting && (
        <ActivityReadiness
          review={review}
          proposal={transplantTimingActivity(row)}
          events={seedbedEvents}
          today={today}
          outdoor
        />
      )}
      <DraftRowNextCrop row={row} />
      <DraftRowSeedCounts row={row} />
      {amendmentScope && (
        <PreparationAmendments
          key={areaKey(row)}
          scope={amendmentScope}
          transplants={amendmentTransplants}
          through={row.plannedDate && row.plannedDate < today ? row.plannedDate : today}
          catalogue={amendmentCatalogue}
          reference={reference}
          history={amendmentHistory}
          items={row.workItems ?? []}
          onChange={(workItems) => changeRow(row.id, { workItems })}
        />
      )}
      <DraftRowDetails row={row} />
      <DraftRowActions row={row} />
    </fieldset>
  );
}

// A green manure cut's calendar is named for the cut and does not go back before its sowing.
function calendarLimits(
  row: DraftActivity,
  sowingDateForCut: DraftPlanner['sowingDateForCut'],
  cutLabel: string,
): CalendarLimits {
  return { label: row.greenManureCut ? cutLabel : undefined, minDay: sowingDateForCut(row.greenManureCut?.sowingId) };
}

// The first line of a layout or composter row is its work recap; a single sown crop is already the title.
function rowOverview(row: DraftActivity, crops: readonly string[]): string | undefined {
  if (row.activityType === 'layout' || row.activityType === 'composter')
    return row.workRecap?.split('\n').slice(0, 2).join(' · ');
  return row.activityType === 'seedbed_sowing' && crops.length === 1 ? undefined : crops.join(', ');
}

// What the card says first: the green manure cut, the planned work, or where the row goes.
function RowLead({
  row,
  overview,
  sowingDateForCut,
}: {
  row: DraftActivity;
  overview: string | undefined;
  sowingDateForCut: DraftPlanner['sowingDateForCut'];
}) {
  if (row.greenManureCut)
    return (
      <GreenManureCutAdvice
        profile={row.greenManureCut.profile}
        cutDate={row.plannedDate}
        sowingDate={sowingDateForCut(row.greenManureCut.sowingId)}
        nextCropDate={row.greenManureCut.nextCropDate}
      />
    );
  if (row.proposal) return overview && <p className="text-sm">{overview}</p>;
  if (row.sowingBatchId) return null;
  return <DraftRowScope row={row} />;
}
