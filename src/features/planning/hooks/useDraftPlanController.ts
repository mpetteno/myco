/*
 * Puts the hooks of a plan draft together: its state, what is derived from it, and the
 * actions on it. The planner value the cards read (plannerContext.ts) and the parts of
 * DraftPlanEditor.tsx's screen (types/draftPlanScreen.ts) are both taken from the result. The plan
 * cannot be left with unsaved changes without the leave prompt.
 */

import { orderPlanActivities } from '@/domain/activities/activityOrder';
import { itemProposal } from '@/domain/activities/draftActivities';
import { workLeft } from '@/domain/activities/planCards';
import { rowsEdited, transplantEditsPending } from '@/domain/activities/planChecks';
import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { DraftPlanState, DraftPlanEditorProps } from '@/features/planning/types/draftPlan';
import type { DraftPlanScreen } from '@/features/planning/types/draftPlanScreen';
import { planCalendarEntry } from '@/features/planning/utils/planCalendarEntry';
import { errorText } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { messageText } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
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
import { usePlanWorkSave } from './usePlanWorkSave';
import { useRecording } from './useRecording';
import { useRecordTogether } from './useRecordTogether';
import { useRowEdits } from './useRowEdits';
import { useScheduledEdits } from './useScheduledEdits';
import { useScheduling } from './useScheduling';
import { useScopeEdits } from './useScopeEdits';
import { useSplit } from './useSplit';
import { useSpreadCorrection } from './useSpreadCorrection';
import { useUndo } from './useUndo';
import { useUnplan } from './useUnplan';

/** The plan of a draft whose review has loaded. */
export function useDraftPlanController({ draft, opened, reload, today }: DraftPlanEditorProps): DraftPlanScreen {
  const { t } = useI18n();
  const display = useCatalogueText();
  const words = { t, entry: display.entry };
  // The draft's source is the one the review and rows were read for (`opened`), which a reload moves on.
  const { seedbedEvents, recordDialog, showHeading = true, onCloseDraft } = draft;
  const { typed } = opened;
  // A reload keeps the activity the plan was opened with among what was typed.
  const added = typed ? { bedId: draft.openedFor.bedId } : draft.openedFor;
  const { close: onClose, draftChanged: onDraftChanged, planSaved: onSaved, ...changes } = draft.events;
  const told = {
    onDraftChanged,
    onUnplanned: changes.unplanned,
    onUndone: changes.undone,
    onSaved,
    recordDialog,
  };
  const openingProps = { seedbedEvents, ...added, ...told, ...opened, reload, today };
  const runner = usePlanRunner();
  const saveWork = usePlanWorkSave({ attempt: runner.attempt, request: runner.request, onSaved });
  const model = usePlanModel({ ...openingProps, request: runner.request });
  const cards = usePlanCards({ ...openingProps, savedRows: model.savedRows });
  const state = { ...openingProps, onClose, ...model, ...runner, ...cards };
  const viewed = { ...state, ...usePlanView(state) };
  const plan: DraftPlanState = { ...viewed, ...usePlannerFocus(viewed) };

  const rowEdits = useRowEdits(plan);
  const scopeEdits = useScopeEdits(plan, rowEdits.changeRow);
  const refresh = useDraftRefresh(plan);
  const draftSave = useDraftSave(plan, refresh);
  const calendar = useActivityAdoption(plan);
  const records = useRecording(plan, calendar);
  const together = useRecordTogether(plan, calendar, records.refreshAfterRecording);
  const undo = useUndo(plan, records.refreshAfterRecording);
  const spread = useSpreadCorrection(plan, records.refreshAfterRecording);
  const { splitting, askSplit, closeSplit, split } = useSplit(plan, refresh);
  const screen = {
    ...plan,
    ...rowEdits,
    ...scopeEdits,
    ...draftSave,
    ...useScheduling(plan, calendar),
    ...useScheduledEdits(plan, calendar, { changeRow: rowEdits.changeRow, showNewSowing: scopeEdits.showNewSowing }),
    ...useUnplan(plan),
    openActivity: plan.openPlannerActivity,
    askUndo: undo.askUndo,
    correctSpread: spread.correctSpread,
    askSplit,
    seedbedEvents: plan.seedbedEvents,
  };
  const planner: DraftPlanner = screen;

  const edited = rowsEdited(plan.projectedRows, plan.savedRows) || plan.removedStoredRowKeys.size > 0;
  const unsavedCalendarEdit = transplantEditsPending(Object.values(plan.scheduledEdits));
  const work = plan.groups.filter(({ id }) => !plan.unneeded.has(id));
  const closing = {
    ready: !!onCloseDraft && !workLeft(work, plan.positionPlans),
    disabled: plan.disabled || plan.needsDraftSave || edited || unsavedCalendarEdit,
    onClose: onCloseDraft,
  };
  const saveBlocker = saveBlockerKey(plan, unsavedCalendarEdit);
  const { failure } = plan;
  const error = failure ? planFailureText(failure, words) : '';
  const { garden, recording } = plan;
  const { base } = plan.review;
  const outOfDate = !!failure && reloadHelps(failure);
  return {
    planner: { view: planner, actions: plannerActions(planner), saveWork },
    showHeading,
    status: {
      ...plan,
      ...rowEdits,
      ...records,
      savePlan: draftSave.savePlan,
      refreshSavedPlan: refresh.refreshSavedPlan,
      error,
      reload: outOfDate ? () => void refresh.reloadPlan() : undefined,
      activityNotice: plan.activityStatus ? messageText(t, plan.activityStatus) : '',
    },
    dates: { ...plan, undo: () => plan.edit({ type: 'suggestedDatesUndone' }) },
    list: { ...plan, documents: { garden, base }, together },
    actions: { ...screen, edited, unsavedCalendarEdit, closing, together },
    calendar: {
      today,
      entries: orderPlanActivities(plan.calendar, ({ item }) => itemProposal(item), { garden, base }).map(
        ({ item, suggestedDay }) => planCalendarEntry(item, { garden, base, t, display }, suggestedDay),
      ),
      open: (id) => screen.openActivity(id),
    },
    seedbed: {
      garden,
      disabled: plan.disabled,
      save: draftSave.saveSeedbed,
      failure: {
        error: failure ? planFailureText(failure, words, 'planning.planChangedSowing') : '',
        reload: outOfDate ? (sowing) => void refresh.reloadPlan(sowing) : undefined,
      },
      typed: typed?.sowing,
    },
    listError: error && !plan.hasRemovals && !plan.pendingRefresh ? error : '',
    record: recording && {
      garden,
      activity: recording.activity,
      date: today,
      onClose: () => plan.edit({ type: 'recordingClosed' }),
      onSubmit: records.completeActivity,
    },
    recordTogether: together.recording && {
      items: together.recording,
      documents: { garden, base },
      today,
      onClose: together.close,
      onSubmit: together.record,
    },
    undo: undo.undoing && { activity: undo.undoing, onClose: undo.closeUndo, onConfirm: undo.undo },
    spread: spread.correcting && {
      activity: spread.correcting,
      onClose: spread.closeCorrection,
      onSaved: spread.corrected,
    },
    split: splitting && { ...splitting, onClose: closeSplit, onConfirm: split },
    leave: {
      // A read after a change, such as the review after Record done, leaves nothing to save; with
      // other changes the prompt still waits for it, as no save can start before it ends.
      dirty: edited || plan.needsDraftSave || (plan.busy && !plan.reading) || unsavedCalendarEdit,
      pending: plan.busy,
      submit: () => draftSave.savePlan(),
      discard: onClose,
      saveUnavailable: saveBlocker && t(saveBlocker),
      help: t(plan.hasRemovals ? 'planning.removalLeaveHelp' : 'planning.leaveHelp'),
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
    stageMulch: planner.stageMulch,
    chooseManualTransplant: planner.chooseManualTransplant,
    stageRemoval: planner.stageRemoval,
    planCutAgain: planner.planCutAgain,
    openActivity: planner.openActivity,
    showNewSowing: planner.showNewSowing,
    linkSowing: planner.linkSowing,
    schedule: planner.schedule,
    openRecordDialog: planner.openRecordDialog,
    openRecordDialogForActivity: planner.openRecordDialogForActivity,
    unplan: planner.unplan,
    askUndo: planner.askUndo,
    correctSpread: planner.correctSpread,
    askSplit: planner.askSplit,
    beginScheduledEdit: planner.beginScheduledEdit,
    saveScheduledEdit: planner.saveScheduledEdit,
    moveTransplant: planner.moveTransplant,
  };
}

// The plan shown is not the one saved: it changed elsewhere, or another member already scheduled the work.
function reloadHelps({ kind, values }: DataError): boolean {
  const refusal = values?.problem;
  const reason = typeof refusal === 'object' && 'key' in refusal ? refusal.key : undefined;
  return kind === 'conflict' || reason === 'activity.alreadyPlanned';
}

// A conflict says who has to reload what, and what is kept (`changed`); the words of any other failure are its own.
function planFailureText(
  failure: DataError,
  { t, entry }: { readonly t: Translator } & Pick<CatalogueText, 'entry'>,
  changed: 'planning.planChanged' | 'planning.planChangedSowing' = 'planning.planChanged',
): string {
  return failure.messageKey === 'error.conflict' ? t(changed) : errorText(failure, t, entry);
}

// Why the draft cannot be saved yet, most urgent first: a failed refresh, then an unsaved calendar edit.
function saveBlockerKey(
  { pendingRefresh, reviewRefreshNeeded }: Pick<DraftPlanState, 'pendingRefresh' | 'reviewRefreshNeeded'>,
  unsavedCalendarEdit: boolean,
): TranslationKey | undefined {
  if (pendingRefresh) return 'planning.draftRefreshFailed';
  if (reviewRefreshNeeded) return 'planning.activityRefreshFailed';
  return unsavedCalendarEdit ? 'planning.batchLeaveHelp' : undefined;
}
