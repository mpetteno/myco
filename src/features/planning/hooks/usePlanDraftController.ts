/*
 * Puts the hooks of a plan draft together: its state, what is derived from it, and the
 * actions on it. The planner value the cards read (plannerContext.ts) and the screen of
 * ReviewSchedule.tsx are both taken from the result. The plan cannot be left with
 * unsaved changes without the leave prompt.
 */

import type { RefObject } from 'react';

import { rowsEdited, transplantEditsPending } from '@/domain/activities/planChecks';
import type { Plan, RefreshContext, ReviewScheduleProps } from '@/features/planning/types/planDraftTypes';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { errorText } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';

import type { Planner } from './plannerContext';
import { useCalendarRows } from './useCalendarRows';
import { useDraftRefresh } from './useDraftRefresh';
import { useDraftSave } from './useDraftSave';
import type { DraftSave } from './useDraftSave';
import { usePlannerFocus } from './usePlannerFocus';
import { usePlanRows } from './usePlanRows';
import { usePlanRunner } from './usePlanRunner';
import { usePlanCards, usePlanProgress, usePlanStatus } from './usePlanState';
import { usePlanRowsView, usePlanTransplantView } from './usePlanView';
import { useRecording } from './useRecording';
import type { ActivityRecording } from './useRecording';
import { useRowEdits } from './useRowEdits';
import type { RowEdits } from './useRowEdits';
import { useScheduledEdits } from './useScheduledEdits';
import { useScheduling } from './useScheduling';
import { useScopeEdits } from './useScopeEdits';
import type { ScopeEdits } from './useScopeEdits';
import { useUnplan } from './useUnplan';

/** What the screen of a plan draft shows and does. The planner part is what its cards read. */
export type PlanDraftScreen = Plan &
  Planner &
  RowEdits &
  ScopeEdits &
  DraftSave &
  ActivityRecording & {
    planner: Planner;
    showHeading: boolean;
    refreshSavedPlan: (next: RefreshContext) => Promise<boolean>;
    /** The failure of the last request, or what the plan last refused, in the language shown. */
    error: string;
    /** What the plan says of the activity it last scheduled or recorded, in the language shown. */
    activityNotice: string;
    /** The rows differ from the saved ones. */
    edited: boolean;
    unsavedCalendarEdit: boolean;
    form: RefObject<HTMLFormElement | null>;
  };

/** The plan of a draft whose review has loaded. */
export function usePlanDraftController(props: ReviewScheduleProps): PlanDraftScreen {
  const { t } = useI18n();
  const { activityFocus: initialFocus, showHeading = true, onClose, ...opened } = props;
  const given = { ...opened, userId: useSignedInUser().id };
  const rows = usePlanRows({ ...given, initialFocus });
  const runner = usePlanRunner();
  const status = usePlanStatus();
  const progress = usePlanProgress();
  const cards = usePlanCards({ ...given, initialRows: rows.initialRows, initialFocus });
  const state = { ...given, onClose, initialFocus, ...rows, ...runner, ...status, ...progress, ...cards };
  const rowsView = usePlanRowsView(state);
  const viewed = { ...state, ...rowsView, ...usePlanTransplantView({ ...state, ...rowsView }) };
  const plan: Plan = { ...viewed, ...usePlannerFocus(viewed) };

  const rowEdits = useRowEdits(plan);
  const scopeEdits = useScopeEdits(plan, rowEdits.changeRow);
  const refresh = useDraftRefresh(plan);
  const draftSave = useDraftSave(plan, refresh);
  const calendar = useCalendarRows(plan);
  const records = useRecording(plan, calendar);
  const screen = {
    ...plan,
    ...rowEdits,
    ...scopeEdits,
    ...draftSave,
    ...useScheduling(plan, calendar),
    ...useScheduledEdits(plan, calendar, { changeRow: rowEdits.changeRow, showNewSowing: scopeEdits.showNewSowing }),
    ...useUnplan(plan),
    seedbedEvents: plan.seedbedEvents,
  };
  const planner: Planner = screen;

  const edited = rowsEdited(plan.editableRows, plan.initialRows) || plan.removedLocalBatches.size > 0;
  const unsavedCalendarEdit = transplantEditsPending(Object.values(plan.scheduledEdits));
  const saveBlocker = saveBlockerKey(plan, unsavedCalendarEdit);
  const saveUnavailable = saveBlocker && t(saveBlocker);
  // A read after a change, such as the review after Record done, leaves nothing to save; with
  // other changes the prompt still waits for it, as no save can start before it ends.
  const changing = plan.pending && !plan.reading;
  const form = useFormLeave({
    dirty: edited || plan.needsDraftSave || changing || unsavedCalendarEdit,
    pending: plan.pending,
    submit: () => draftSave.savePlan(),
    discard: onClose,
    saveUnavailable,
    help: t(plan.hasRemovals ? 'timeline.draftPlanRemovalLeaveHelp' : 'timeline.draftPlanLeaveHelp'),
  });

  return {
    ...screen,
    ...records,
    planner,
    showHeading,
    refreshSavedPlan: refresh.refreshSavedPlan,
    error: plan.failure ? errorText(plan.failure, t) : '',
    activityNotice: plan.activityStatus ? t(plan.activityStatus.key, { activity: plan.activityStatus.activity }) : '',
    edited,
    unsavedCalendarEdit,
    form,
  };
}

// Why the draft cannot be saved yet, most urgent first: a failed refresh, then an unsaved calendar edit.
function saveBlockerKey(
  { refreshContext, reviewRefreshNeeded }: Pick<Plan, 'refreshContext' | 'reviewRefreshNeeded'>,
  unsavedCalendarEdit: boolean,
): TranslationKey | undefined {
  if (refreshContext) return 'timeline.sowingRemovalRefreshFailed';
  if (reviewRefreshNeeded) return 'timeline.activityReviewRefreshFailed';
  return unsavedCalendarEdit ? 'timeline.transplantEditLeaveHelp' : undefined;
}
