import { useRef } from 'react';

import { isPreparationActivity } from '@/domain/activities/activityTitle';
import { calendarItems } from '@/domain/activities/planCards';
import { emptySeedbed, setManualSowing } from '@/domain/seedbed/seedbed';
import { TimelineDialog } from '@/features/actual-state/components/TimelineDialog';
import { PlannerContext } from '@/features/planning/hooks/plannerContext';
import { usePlanDraftController } from '@/features/planning/hooks/usePlanDraftController';
import type { ReviewScheduleProps } from '@/features/planning/types/planDraftTypes';
import { planCalendarEntry } from '@/features/planning/utils/planCalendarEntry';
import { planColumns } from '@/features/planning/utils/planColumns';
import { SeedbedPage } from '@/features/seedbed/components/SeedbedPage';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ErrorText } from '@/shared/ui/ErrorText';

import { DraftCalendar } from './DraftCalendar';
import { PlanActivityList } from './PlanActivityList';
import { PlanDraftActions } from './PlanDraftActions';
import { PlanDraftStatus } from './PlanDraftStatus';

/** The plan of a draft that has not been recorded: its rows, the calendar they go to and the seedbed behind them. */
export function ReviewSchedule(props: ReviewScheduleProps) {
  const { t } = useI18n();
  const screen = usePlanDraftController(props);
  const seedbedSection = useRef<HTMLDetailsElement>(null);
  const { garden, review, today, cardForItem, error, recording, savePlan } = screen;
  const calendarEntries = calendarItems(screen.planItems, cardForItem, screen.positionPlans).map((item) =>
    planCalendarEntry(
      item,
      { garden, base: review.base, t },
      item.kind === 'draft' && !cardForItem.has(item.id) && !isPreparationActivity(item.row.activityType)
        ? screen.timingFor(item.row)?.suggestedDay
        : undefined,
    ),
  );
  return (
    <PlannerContext value={screen.planner}>
      <form
        data-timeline-form
        noValidate
        ref={screen.form}
        // Enter in a field would submit the plan and schedule every ready row: only the button schedules.
        onSubmit={(event) => event.preventDefault()}
        className="space-y-4"
      >
        {screen.showHeading && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
        <PlanDraftStatus screen={screen} />
        <div className={planColumns}>
          <DraftCalendar today={today} entries={calendarEntries} onActivity={(id) => screen.revealActivity(id)} />
          <section aria-label={t('planning.draftActivities')} className="min-w-0 space-y-4">
            <PlanActivityList screen={screen} />
            {error && !screen.hasRemovals && !screen.refreshContext && <ErrorText role="alert">{error}</ErrorText>}
            <PlanDraftActions
              screen={screen}
              onSeedbed={() => {
                const section = seedbedSection.current;
                if (!section) return;
                section.open = true;
                section.querySelector<HTMLElement>('summary')?.focus();
              }}
            />
          </section>
        </div>
      </form>
      <details ref={seedbedSection} className="mt-4 rounded-xl border border-stone-200 dark:border-stone-700">
        <summary className="min-h-11 cursor-pointer content-center px-3 text-sm font-semibold">
          {t('timeline.seedbedPlanning')}
        </summary>
        <SeedbedPage
          draft={garden}
          references={screen.reference.references}
          location={garden.location}
          userId={screen.userId}
          disabled={screen.disabled}
          onSave={(plant, count) => savePlan(setManualSowing(garden.seedbed ?? emptySeedbed, plant, count))}
        />
      </details>
      {recording && (
        <TimelineDialog
          action="done"
          garden={garden}
          task={recording.task}
          pastCompletion
          start={{ date: today, title: recording.task.title, notes: recording.task.notes }}
          onClose={() => screen.setRecording(undefined)}
          onSubmit={({ event, actual, actualProductAmount }) =>
            screen.completeActivity(event, actual, actualProductAmount)
          }
        />
      )}
    </PlannerContext>
  );
}
