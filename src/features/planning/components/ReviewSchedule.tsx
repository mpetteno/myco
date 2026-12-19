import { useRef } from 'react';

import { emptySeedbed, setManualSowing } from '@/domain/seedbed/seedbed';
import { PlannerActionsContext, PlannerViewContext } from '@/features/planning/hooks/plannerContext';
import { usePlanDraftController } from '@/features/planning/hooks/usePlanDraftController';
import type { ReviewScheduleProps } from '@/features/planning/types/planDraftTypes';
import { planColumns } from '@/features/planning/utils/planColumns';
import { SeedbedPage } from '@/features/seedbed/components/SeedbedPage';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { ErrorText } from '@/shared/ui/ErrorText';

import { DraftCalendar } from './DraftCalendar';
import { PlanActivityList } from './PlanActivityList';
import { PlanDraftActions } from './PlanDraftActions';
import { PlanDraftStatus } from './PlanDraftStatus';

/** The plan of a draft that has not been recorded: its rows, the calendar they go to and the seedbed behind them. */
export function ReviewSchedule(props: ReviewScheduleProps) {
  const { t } = useI18n();
  const { planner, status, list, actions, calendar, seedbed, listError, record, leave } = usePlanDraftController(props);
  const form = useFormLeave(leave);
  const seedbedSection = useRef<HTMLDetailsElement>(null);
  return (
    <PlannerViewContext value={planner.view}>
      <PlannerActionsContext value={planner.actions}>
        <form
          data-timeline-form
          noValidate
          ref={form}
          // Enter in a field would submit the plan and schedule every ready row: only the button schedules.
          onSubmit={(event) => event.preventDefault()}
          className="space-y-4"
        >
          {props.draft.showHeading !== false && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
          <PlanDraftStatus status={status} />
          <div className={planColumns}>
            <DraftCalendar today={calendar.today} entries={calendar.entries} onActivity={calendar.open} />
            <section aria-label={t('planning.draftActivities')} className="min-w-0 space-y-4">
              <PlanActivityList list={list} />
              {listError && <ErrorText role="alert">{listError}</ErrorText>}
              <PlanDraftActions
                actions={actions}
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
            draft={seedbed.garden}
            location={seedbed.garden.location}
            disabled={seedbed.disabled}
            onSave={(plant, count) =>
              seedbed.save(setManualSowing(seedbed.garden.seedbed ?? emptySeedbed, plant, count))
            }
          />
        </details>
        {record && props.draft.recordDialog(record)}
      </PlannerActionsContext>
    </PlannerViewContext>
  );
}
