/*
 * Puts the hooks of a plan draft together: its state, what is derived from it, and the
 * actions on it. The planner value the cards read (plannerContext.ts) and the parts of
 * DraftPlanEditor.tsx's screen (types/draftPlanScreen.ts) are both taken from the result. The plan
 * cannot be left with unsaved changes without the leave prompt.
 */

import { rowsEdited, transplantEditsPending } from '@/domain/activities/planChecks';
import type { DraftPlanState, DraftPlanEditorProps } from '@/features/planning/types/draftPlan';
import type { DraftPlanScreen } from '@/features/planning/types/draftPlanScreen';
import { planCalendarEntry } from '@/features/planning/utils/planCalendarEntry';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { errorText } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { DraftPlanner, PlannerActions } from './plannerContext';
import { useActivityAdoption } from './useActivityAdoption';
import { useDraftRefresh } from './useDraftRefresh';
import { useDraftSave } from './useDraftSave';
import { usePlanCards } from './usePlanCards';
import { usePlanModel } from './usePlanModel';
import { usePlannerFocus } from './usePlannerFocus';
import { usePlanRunner } from './usePlanRunner';
import { usePlanView } from './usePlanView';
import { useRecording } from './useRecording';
import { useRowEdits } from './useRowEdits';
import { useScheduledEdits } from './useScheduledEdits';
import { useScheduling } from './useScheduling';
import { useScopeEdits } from './useScopeEdits';
import { useUnplan } from './useUnplan';

/** The plan of a draft whose review has loaded. */
export function useDraftPlanController({ draft, opened, today }: DraftPlanEditorProps): DraftPlanScreen {
  const { t } = useI18n();
  // The draft's source is the one the review and rows were read for (`opened`), which a reload moves on.
  const { seedbedEvents, recordDialog, showHeading = true } = draft;
  const { activityFocus: initialFocus, ...openedFor } = draft.openedFor;
  const { close: onClose, draftChanged: onDraftChanged, unplanned: onUnplanned, planSaved: onSaved } = draft.events;
  const told = { onDraftChanged, onUnplanned, onSaved, recordDialog };
  const openingProps = { seedbedEvents, ...openedFor, ...told, ...opened, today, userId: useSignedInUser().id };
  const runner = usePlanRunner();
  const model = usePlanModel({ ...openingProps, initialFocus, request: runner.request });
  const cards = usePlanCards({ ...openingProps, savedRows: model.savedRows, initialFocus });
  const state = { ...openingProps, onClose, initialFocus, ...model, ...runner, ...cards };
  const viewed = { ...state, ...usePlanView(state) };
  const plan: DraftPlanState = { ...viewed, ...usePlannerFocus(viewed) };

  const rowEdits = useRowEdits(plan);
  const scopeEdits = useScopeEdits(plan, rowEdits.changeRow);
  const refresh = useDraftRefresh(plan);
  const draftSave = useDraftSave(plan, refresh);
  const calendar = useActivityAdoption(plan);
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
  const planner: DraftPlanner = screen;

  const edited = rowsEdited(plan.projectedRows, plan.savedRows) || plan.removedStoredRowKeys.size > 0;
  const unsavedCalendarEdit = transplantEditsPending(Object.values(plan.scheduledEdits));
  const saveBlocker = saveBlockerKey(plan, unsavedCalendarEdit);
  const error = plan.failure ? errorText(plan.failure, t) : '';
  const { garden, recording } = plan;
  const { base } = plan.review;
  return {
    planner: { view: planner, actions: plannerActions(planner) },
    showHeading,
    status: {
      ...plan,
      ...rowEdits,
      ...records,
      savePlan: draftSave.savePlan,
      refreshSavedPlan: refresh.refreshSavedPlan,
      error,
      reload: plan.failure?.messageKey === 'timeline.planRowsChanged' ? () => opened.reload(plan.source) : undefined,
      activityNotice: plan.activityStatus ? t(plan.activityStatus.key, { activity: plan.activityStatus.activity }) : '',
    },
    list: { ...plan, documents: { garden, base } },
    actions: { ...screen, edited, unsavedCalendarEdit },
    calendar: {
      today,
      entries: plan.calendar.map(({ item, suggestedDay }) =>
        planCalendarEntry(item, { garden, base, t }, suggestedDay),
      ),
      open: (id) => screen.revealActivity(id),
    },
    seedbed: { garden, disabled: plan.disabled, save: draftSave.savePlan },
    listError: error && !plan.hasRemovals && !plan.pendingRefresh ? error : '',
    record: recording && {
      garden,
      activity: recording.activity,
      date: today,
      onClose: () => plan.edit({ type: 'recordingClosed' }),
      onSubmit: records.completeActivity,
    },
    leave: {
      // A read after a change, such as the review after Record done, leaves nothing to save; with
      // other changes the prompt still waits for it, as no save can start before it ends.
      dirty: edited || plan.needsDraftSave || (plan.busy && !plan.reading) || unsavedCalendarEdit,
      pending: plan.busy,
      submit: () => draftSave.savePlan(),
      discard: onClose,
      saveUnavailable: saveBlocker && t(saveBlocker),
      help: t(plan.hasRemovals ? 'timeline.draftPlanRemovalLeaveHelp' : 'timeline.draftPlanLeaveHelp'),
    },
  };
}

// What the cards do, apart from what they show.
function plannerActions(planner: DraftPlanner): PlannerActions {
  return {
    showSowing: planner.showSowing,
    showTransplantDay: planner.showTransplantDay,
    changeScheduledBatch: planner.changeScheduledBatch,
    clearScheduledEdit: planner.clearScheduledEdit,
    fail: planner.fail,
    changeRow: planner.changeRow,
    addRow: planner.addRow,
    clearTransplantDay: planner.clearTransplantDay,
    changeScope: planner.changeScope,
    chooseEstablishment: planner.chooseEstablishment,
    chooseManualTransplant: planner.chooseManualTransplant,
    stageRemoval: planner.stageRemoval,
    planCutAgain: planner.planCutAgain,
    revealActivity: planner.revealActivity,
    showNewSowing: planner.showNewSowing,
    linkSowing: planner.linkSowing,
    schedule: planner.schedule,
    openRecordDialog: planner.openRecordDialog,
    openRecordDialogForActivity: planner.openRecordDialogForActivity,
    unplan: planner.unplan,
    beginScheduledEdit: planner.beginScheduledEdit,
    saveScheduledEdit: planner.saveScheduledEdit,
  };
}

// Why the draft cannot be saved yet, most urgent first: a failed refresh, then an unsaved calendar edit.
function saveBlockerKey(
  { pendingRefresh, reviewRefreshNeeded }: Pick<DraftPlanState, 'pendingRefresh' | 'reviewRefreshNeeded'>,
  unsavedCalendarEdit: boolean,
): TranslationKey | undefined {
  if (pendingRefresh) return 'timeline.sowingRemovalRefreshFailed';
  if (reviewRefreshNeeded) return 'timeline.activityReviewRefreshFailed';
  return unsavedCalendarEdit ? 'timeline.transplantEditLeaveHelp' : undefined;
}
