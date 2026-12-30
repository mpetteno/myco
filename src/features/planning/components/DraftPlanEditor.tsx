import { useRef } from 'react';

import { emptySeedbed, setManualSowing } from '@/domain/seedbed/seedbed';
import { AmendmentSheet } from '@/features/calendar/components/AmendmentSheet';
import { PlannerActionsContext, PlannerViewContext } from '@/features/planning/hooks/plannerContext';
import { useDraftPlanController } from '@/features/planning/hooks/useDraftPlanController';
import type { DraftPlanEditorProps } from '@/features/planning/types/draftPlan';
import { UndoActivityDialog } from '@/features/records/components/UndoActivityDialog';
import { WorkSaveScope } from '@/features/records/hooks/workSaveScope';
import { SeedbedPage } from '@/features/seedbed/components/SeedbedPage';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Disclosure } from '@/shared/ui/Disclosure';

import { DraftCalendar } from './DraftCalendar';
import { DraftPlanActions } from './DraftPlanActions';
import { DraftPlanStatus } from './DraftPlanStatus';
import { PlanActivityList } from './PlanActivityList';
import { PlanError } from './PlanError';
import { RecordTogetherDialog } from './RecordTogetherDialog';
import { SplitPlantingDialog } from './SplitPlantingDialog';
import { SuggestedDates } from './SuggestedDates';

/** The plan of a draft that has not been recorded: its rows, the calendar they go to and the seedbed behind them. */
export function DraftPlanEditor(props: DraftPlanEditorProps) {
  const { t } = useI18n();
  const {
    planner,
    status,
    dates,
    list,
    actions,
    calendar,
    seedbed,
    listError,
    record,
    recordTogether,
    undo,
    spread,
    split,
    leave,
  } = useDraftPlanController(props);
  const form = useFormLeave(leave);
  const seedbedSection = useRef<HTMLDetailsElement>(null);
  return (
    <PlannerViewContext value={planner.view}>
      <PlannerActionsContext value={planner.actions}>
        <WorkSaveScope value={planner.saveWork}>
          <form
            data-timeline-form
            noValidate
            ref={form}
            // Enter in a field would submit the plan and schedule every ready row: only the button schedules.
            onSubmit={(event) => event.preventDefault()}
            className="space-y-4"
          >
            {props.draft.showHeading !== false && <h2 className="font-semibold">{t('planning.title')}</h2>}
            <DraftPlanStatus status={status} />
            <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
              <DraftCalendar
                today={calendar.today}
                entries={calendar.entries}
                onActivity={calendar.open}
                renderDay={props.draft.renderDay}
              />
              <section aria-label={t('planning.draftActivities')} className="min-w-0 space-y-4">
                <SuggestedDates dates={dates} />
                <PlanActivityList list={list} />
                {listError && <PlanError error={listError} busy={status.busy} reload={status.reload} />}
                <DraftPlanActions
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
          {/* Open from the start when a sowing's dialog comes back after a reload: a closed part hides it. */}
          <Disclosure
            ref={seedbedSection}
            open={!!seedbed.typed || undefined}
            className="mt-4"
            title={t('planning.seedbed')}
          >
            <SeedbedPage
              draft={seedbed.garden}
              location={seedbed.garden.location}
              disabled={seedbed.disabled}
              failure={seedbed.failure}
              typed={seedbed.typed}
              onSave={(crop, count) =>
                seedbed.save(setManualSowing(seedbed.garden.seedbed ?? emptySeedbed, crop, count))
              }
            />
          </Disclosure>
          {record && props.draft.recordDialog(record)}
          {recordTogether && <RecordTogetherDialog {...recordTogether} />}
          {undo && <UndoActivityDialog {...undo} />}
          {spread && <AmendmentSheet {...spread} />}
          {split && <SplitPlantingDialog {...split} />}
        </WorkSaveScope>
      </PlannerActionsContext>
    </PlannerViewContext>
  );
}
