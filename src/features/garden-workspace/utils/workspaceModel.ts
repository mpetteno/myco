/*
 * How each move changes where the garden workspace stands: a move sends one event, and the
 * reducer gives the model that follows. Also where the workspace starts, which screen shows
 * (with what lies outside the model passed in), and what the address says. Nothing here
 * reads the backend or React. The types are in types/workspaceModel.ts, and what a move that
 * leaves something does first in leaveSteps.ts.
 */

import { sameDocument } from '@/domain/gardens/gardenDocument';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import { shownScene } from '@/features/actual-state/utils/shownState';
import type { BedFocus, ShownState } from '@/features/actual-state/utils/shownState';
import type {
  StartingView,
  WorkspaceAround,
  WorkspaceEvent,
  WorkspaceModel,
  WorkspacePayloads,
  WorkspaceShown,
} from '@/features/garden-workspace/types/workspaceModel';
import type { GardenWorkspaceView, Place } from '@/shared/navigation/address';

type Step<Type extends keyof WorkspacePayloads> = (
  model: WorkspaceModel,
  event: WorkspaceEvent<Type>,
) => WorkspaceModel;

const inlineKinds = new Set(['copy', 'rename', 'revise']);

// Leaving the drafts for another screen forgets the phone bed and why its draft did not open.
const noPhoneBed = { phoneBedEdit: undefined, bedDraftError: undefined };

// Each event's step. A shown state read from the calendar remembers the day it was opened from, once.
const steps: { [Type in keyof WorkspacePayloads]: Step<Type> } = {
  stateShown: (model, { shownState }) => ({ ...model, shownState }),
  dayShown: (model, { shownState }) => ({ ...model, shownState, activityReturn: undefined }),
  outcomeRecorded: (model, { shownState }) => ({ ...model, shownState, activityReturn: undefined }),
  activityShown: (model, { shownState, activity, keepBedId, fromCalendar }) => ({
    ...model,
    shownState,
    activityReturn: fromCalendar ? (model.activityReturn ?? dayOf(model)) : undefined,
    // The calendar holds the activity's actions and the way back: work added from the sidebar opens it.
    actualStateCalendar: fromCalendar || model.actualStateCalendar,
    gardenView: activity && isSeedbedOnlyActivity(activity) ? 'seedbed' : 'layout',
    focusedBed: areaActivityBed(shownState) ?? shownScene(shownState)?.beds.find((bed) => bed.id === keepBedId),
  }),
  calendarDayReturned: (model, { shownState }) => {
    const back = model.activityReturn;
    const restored = back ? { gardenView: back.view, focusedBed: back.bed } : {};
    return { ...model, ...restored, shownState, activityReturn: undefined };
  },
  resultShown: (model, { shownState }) => ({
    ...model,
    page: 'actualState',
    shownState,
    activityReturn: undefined,
    focusedBed: areaActivityBed(shownState),
    gardenView: viewForShownState(shownState),
  }),
  viewChanged: (model, { view }) => ({
    ...model,
    gardenView: view,
    activityReturn: undefined,
    focusedBed: view === 'seedbed' ? undefined : model.focusedBed,
  }),
  bedFocused: (model, { bed }) => ({ ...model, focusedBed: bed }),
  actualStateCalendarOpened: (model) => ({ ...model, actualStateCalendar: true }),
  actualStateCalendarClosed: (model) => ({
    ...model,
    actualStateCalendar: false,
    action: model.action?.surface === 'actualState' ? undefined : model.action,
  }),
  actualStatePageShown: (model, { bed, today }) => ({
    ...model,
    ...noPhoneBed,
    ...(bed ? { gardenView: 'layout', shownState: { kind: 'empty', date: today } } : {}),
    page: 'actualState',
    bedIdForNextDraft: undefined,
    requestedPlan: undefined,
    draftListOpen: false,
    focusedBed: bed,
  }),
  draftsOpened: (model, { bedId }) => ({
    ...model,
    ...noPhoneBed,
    phoneFocus: undefined,
    bedIdForNextDraft: bedId,
    draftListOpen: true,
    page: 'drafts',
  }),
  draftBedEntered: (model) => ({ ...model, gardenView: 'layout', draftListOpen: false, page: 'drafts' }),
  phoneBedEdited: (model, { bed, inDraft }) => ({
    ...model,
    phoneBedEdit: bed,
    bedDraftError: undefined,
    gardenView: 'layout',
    phoneFocus: undefined,
    bedIdForNextDraft: inDraft ? undefined : bed.id,
    draftListOpen: !inDraft,
    page: 'drafts',
  }),
  phoneRecapReturned: (model) => ({
    ...model,
    ...noPhoneBed,
    bedIdForNextDraft: undefined,
    draftListOpen: false,
    page: 'actualState',
  }),
  phoneMapOpened: (model, { view, bedId, bed }) => ({
    ...model,
    focusedBed: bed,
    actualStateCalendar: false,
    gardenView: view,
    phoneFocus: { bedId },
  }),
  phoneComposterOpened: (model, { shownState, composterId }) => ({
    ...model,
    activityReturn: undefined,
    focusedBed: undefined,
    actualStateCalendar: false,
    gardenView: 'layout',
    shownState,
    phoneFocus: { composterId },
  }),
  phoneFocusClosed: (model) => ({ ...model, phoneFocus: undefined }),
  draftListOpened: (model, { bedId }) => ({
    ...model,
    bedIdForNextDraft: bedId,
    bedDraftError: undefined,
    draftListOpen: true,
  }),
  draftClosedElsewhere: (model) => ({ ...model, draftListOpen: true }),
  bedMissing: (model, { message }) => ({ ...model, bedDraftError: message }),
  draftChosen: (model, { plan }) => ({
    ...model,
    bedDraftError: undefined,
    bedIdForNextDraft: undefined,
    draftListOpen: false,
    requestedPlan: undefined,
    action: plan ?? model.action,
  }),
  draftCopied: (model) => ({ ...model, bedIdForNextDraft: undefined, draftListOpen: false, page: 'drafts' }),
  copyStarted: (model, { action, inDraftList }) => ({
    ...model,
    bedDraftError: undefined,
    page: 'drafts',
    draftListOpen: inDraftList || model.draftListOpen,
    action,
  }),
  correctionStarted: (model, { shownState }) => ({ ...model, shownState, activityReturn: undefined, page: 'drafts' }),
  correctionEditorClosed: (model) => ({ ...model, page: 'actualState' }),
  planRequested: (model, { date, title }) => ({
    ...model,
    requestedPlan: { date, title },
    bedIdForNextDraft: undefined,
    draftListOpen: true,
    page: 'drafts',
  }),
  requestedPlanCancelled: (model) => ({ ...model, requestedPlan: undefined }),
  requestedPlanOpened: (model, { action }) => ({ ...model, action, requestedPlan: undefined }),
  dialogOpened: (model, { action }) => ({ ...model, action }),
  dialogClosed: (model) => ({ ...model, action: undefined }),
  fullCalendarClosed: (model) => (model.action?.surface === 'fullCalendar' ? { ...model, action: undefined } : model),
  draftActionsOpened: (model) => ({ ...model, draftActionsOpen: true }),
  draftActionsClosed: (model) => ({ ...model, draftActionsOpen: false }),
  discardAsked: (model, { run }) => ({ ...model, discard: { run } }),
  discardAnswered: (model) => ({ ...model, discard: undefined }),
  draftOpened: (model, { draft, bedId }) => ({
    ...model,
    openDraft: { opened: draft, saved: draft },
    bedToOpen: bedId && draft.document.beds.some((bed) => bed.id === bedId) ? { id: bedId } : undefined,
    editorRevision: model.editorRevision + 1,
  }),
  openDraftSaved: (model, { draft }) => {
    const open = model.openDraft;
    if (open?.saved.id !== draft.id) return model;
    // A rename shows its title; the editor keeps the draft it opened.
    const opened = open.opened.title === draft.title ? open.opened : { ...open.opened, title: draft.title };
    return { ...model, openDraft: { opened, saved: draft } };
  },
  openDraftGone: (model) => ({
    ...model,
    openDraft: undefined,
    bedToOpen: undefined,
    // The plan goes with its draft.
    action: model.action?.kind === 'plan' ? undefined : model.action,
  }),
  bedOpened: (model, { id }) => ({ ...model, bedToOpen: id === undefined ? undefined : { id } }),
  correctionOpened: (model, { correction }) => ({ ...model, correction, correctionDirty: false }),
  correctionCleared: (model) => ({ ...model, correction: undefined, correctionDirty: false }),
  correctionSaved: (model, { garden }) => {
    const dirty = !!model.correction && !sameDocument(garden, model.correction.record.scene);
    return dirty === model.correctionDirty ? model : { ...model, correctionDirty: dirty };
  },
  notesOpened: (model, { location }) => ({ ...model, notes: location }),
  notesClosed: (model) => ({ ...model, notes: undefined }),
};

/** Where this garden's workspace starts: the page the address names, else the page the person came from. */
export function startingView(place: Place, previous: Place | undefined, gardenId: string): StartingView | undefined {
  return viewOf(place, gardenId) ?? (previous && viewOf(previous, gardenId));
}

/** The model a workspace opens with. On a phone the seedbed's address opens its screen, and any other address of Actual state the recap. */
export function startingModel(
  view: StartingView | undefined,
  { phoneLayout, today }: { phoneLayout: boolean; today: string },
): WorkspaceModel {
  return {
    page: view?.page ?? 'actualState',
    gardenView: view?.view ?? 'layout',
    shownState: { kind: 'empty', date: today },
    focusedBed: undefined,
    activityReturn: undefined,
    actualStateCalendar: false,
    draftListOpen: false,
    bedIdForNextDraft: undefined,
    requestedPlan: undefined,
    phoneFocus: phoneLayout && view?.page === 'actualState' && view.view === 'seedbed' ? {} : undefined,
    phoneBedEdit: undefined,
    bedDraftError: undefined,
    action: undefined,
    draftActionsOpen: false,
    discard: undefined,
    openDraft: undefined,
    bedToOpen: undefined,
    editorRevision: 0,
    correction: undefined,
    correctionDirty: false,
    notes: undefined,
  };
}

/** The model after `event`. */
export function workspaceReducer<Type extends keyof WorkspacePayloads>(
  model: WorkspaceModel,
  event: WorkspaceEvent<Type>,
): WorkspaceModel {
  const step: Step<Type> = steps[event.type];
  return step(model, event);
}

/** Which screen shows. */
export function shown(
  model: Pick<
    WorkspaceModel,
    'page' | 'action' | 'draftListOpen' | 'discard' | 'phoneFocus' | 'openDraft' | 'correction' | 'notes'
  >,
  around: WorkspaceAround,
): WorkspaceShown {
  const { page, action, draftListOpen, discard } = model;
  const { fullCalendarOpen } = around;
  const notes = !!model.notes;
  const correcting = !!model.correction;
  const draftOpen = !!model.openDraft;
  const draftPlanVisible =
    action?.kind === 'plan' && draftOpen && (action.surface !== 'fullCalendar' || fullCalendarOpen);
  const covered = notes || fullCalendarOpen || draftPlanVisible;
  const phoneVisible = around.phoneLayout && !model.phoneFocus && page === 'actualState' && !covered;
  const overEditor = !!action || !!discard || draftListOpen;
  return {
    draftPlanVisible,
    phoneVisible,
    actualStateVisible: page === 'actualState' && !phoneVisible && !covered,
    draftVisible: page === 'drafts' && !covered,
    draftListShown: !correcting && (draftListOpen || !draftOpen),
    inlineDialogSurface: action?.surface && inlineKinds.has(action.kind) ? action.surface : undefined,
    editorActive:
      around.active && !notes && !fullCalendarOpen && !around.busy && page === 'drafts' && !correcting && !overEditor,
    editorHidden: notes || fullCalendarOpen || overEditor,
    editorUnderneath: page === 'drafts' && !draftListOpen && (draftOpen || correcting),
  };
}

/**
 * What the address says of the workspace: the page, Actual state's view (on a phone the seedbed
 * only while its screen is open: the recap has no view) and the draft open in the editor.
 */
export function addressParts(
  model: Pick<WorkspaceModel, 'page' | 'gardenView' | 'draftListOpen' | 'phoneFocus' | 'openDraft' | 'correction'>,
  around: Pick<WorkspaceAround, 'phoneLayout'>,
): Required<Pick<StartingView, 'page' | 'view'>> & Pick<StartingView, 'draftId'> {
  const { page } = model;
  const view = page === 'actualState' && !(around.phoneLayout && !model.phoneFocus) ? model.gardenView : 'layout';
  const draftId =
    page === 'drafts' && !model.draftListOpen && !model.correction ? model.openDraft?.opened.id : undefined;
  return { page, view, draftId };
}

/** The screen a shown state opens on: the seedbed for seedbed work, else the layout. */
export function viewForShownState(shownState: ShownState): GardenWorkspaceView {
  return shownState.kind === 'seedbed' ||
    (shownState.kind === 'planned' && isSeedbedOnlyActivity(shownState.activity.activityType))
    ? 'seedbed'
    : 'layout';
}

// The bed a shown state is about, when it is about one area or one plant outcome.
function areaActivityBed(shownState: ShownState): BedFocus | undefined {
  const bedId = shownBedId(shownState);
  return bedId ? shownScene(shownState)?.beds.find((bed) => bed.id === bedId) : undefined;
}

// The day Actual state shows, to go back to from an activity.
function dayOf({ shownState, gardenView, focusedBed }: WorkspaceModel) {
  return { date: shownState.date, view: gardenView, bed: focusedBed };
}

// What a place says of where this garden's workspace starts, when it is a page of this garden.
function viewOf(place: Place, gardenId: string): StartingView | undefined {
  if (place.screen !== 'garden' || place.gardenId !== gardenId) return undefined;
  return { page: place.page, view: place.view, draftId: place.draftId };
}

// A plant outcome names its bed; otherwise an activity about one area does.
function shownBedId(shownState: ShownState): string | undefined {
  if (shownState.kind === 'recorded' && shownState.record.plantOutcome) return shownState.record.bedId;
  const activity = shownState.kind === 'planned' || shownState.kind === 'recorded' ? shownState.activity : undefined;
  return activity?.areaId ? activity.bedId : undefined;
}
