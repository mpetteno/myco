/*
 * How each move changes where the garden workspace stands: a move sends one event, and the
 * reducer gives the model that follows. Also where the workspace starts, which screen shows
 * (with what lies outside the model passed in), and what the address says. Nothing here
 * reads the backend or React. The types are in types/workspaceModel.ts.
 */

import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type {
  LeaveMove,
  LeaveSituation,
  LeaveStep,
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

// Each event's step. An inspection read from the calendar remembers the day it was opened from, once.
const steps: { [Type in keyof WorkspacePayloads]: Step<Type> } = {
  inspected: (model, { inspection }) => ({ ...model, inspection }),
  dayShown: (model, { inspection }) => ({ ...model, inspection, activityReturn: undefined }),
  outcomeRecorded: (model, { inspection }) => ({ ...model, inspection, activityReturn: undefined }),
  activityShown: (model, { inspection, activity, keepBedId, fromCalendar }) => ({
    ...model,
    inspection,
    activityReturn: fromCalendar ? (model.activityReturn ?? dayOf(model)) : undefined,
    gardenView: activity && isSeedbedOnlyActivity(activity) ? 'seedbed' : 'layout',
    inspectionBed:
      areaActivityBed(inspection) ?? inspectionDocument(inspection)?.beds.find((bed) => bed.id === keepBedId),
  }),
  calendarDayReturned: (model, { inspection }) => {
    const back = model.activityReturn;
    const restored = back ? { gardenView: back.view, inspectionBed: back.bed } : {};
    return { ...model, ...restored, inspection, activityReturn: undefined };
  },
  calendarRecordShown: (model, { inspection }) => ({
    ...model,
    inspection,
    inspectionBed: model.activityReturn ? model.activityReturn.bed : model.inspectionBed,
    activityReturn: undefined,
    gardenView: 'layout',
  }),
  resultShown: (model, { inspection }) => ({
    ...model,
    page: 'inspect',
    inspection,
    activityReturn: undefined,
    inspectionBed: areaActivityBed(inspection),
    gardenView: viewForInspection(inspection),
  }),
  viewChanged: (model, { view }) => ({
    ...model,
    gardenView: view,
    activityReturn: undefined,
    inspectionBed: view === 'seedbed' ? undefined : model.inspectionBed,
  }),
  bedFocused: (model, { bed }) => ({ ...model, inspectionBed: bed }),
  inspectionCalendarOpened: (model) => ({ ...model, inspectionCalendar: true }),
  inspectionCalendarClosed: (model) => ({
    ...model,
    inspectionCalendar: false,
    action: model.action?.surface === 'inspection' ? undefined : model.action,
  }),
  inspectPageShown: (model, { bed, today }) => ({
    ...model,
    ...noPhoneBed,
    ...(bed ? { gardenView: 'layout', inspection: { kind: 'empty', date: today } } : {}),
    page: 'inspect',
    pickerBedId: undefined,
    requestedPlan: undefined,
    chooserOpen: false,
    inspectionBed: bed,
  }),
  draftsOpened: (model, { bedId }) => ({
    ...model,
    ...noPhoneBed,
    phoneInspection: undefined,
    pickerBedId: bedId,
    chooserOpen: true,
    page: 'drafts',
  }),
  draftBedEntered: (model) => ({ ...model, gardenView: 'layout', chooserOpen: false, page: 'drafts' }),
  phoneBedEdited: (model, { bed, inDraft }) => ({
    ...model,
    phoneBedEdit: bed,
    bedDraftError: undefined,
    gardenView: 'layout',
    phoneInspection: undefined,
    pickerBedId: inDraft ? undefined : bed.id,
    chooserOpen: !inDraft,
    page: 'drafts',
  }),
  phoneRecapReturned: (model) => ({
    ...model,
    ...noPhoneBed,
    pickerBedId: undefined,
    chooserOpen: false,
    page: 'inspect',
  }),
  phoneMapOpened: (model, { view, bedId, bed }) => ({
    ...model,
    inspectionBed: bed,
    inspectionCalendar: false,
    gardenView: view,
    phoneInspection: { bedId },
  }),
  phoneComposterOpened: (model, { inspection, composterId }) => ({
    ...model,
    activityReturn: undefined,
    inspectionBed: undefined,
    inspectionCalendar: false,
    gardenView: 'layout',
    inspection,
    phoneInspection: { composterId },
  }),
  phoneInspectionClosed: (model) => ({ ...model, phoneInspection: undefined }),
  pickerOpened: (model, { bedId }) => ({ ...model, pickerBedId: bedId, bedDraftError: undefined, chooserOpen: true }),
  draftClosedElsewhere: (model) => ({ ...model, chooserOpen: true }),
  bedMissing: (model, { message }) => ({ ...model, bedDraftError: message }),
  draftChosen: (model, { plan }) => ({
    ...model,
    bedDraftError: undefined,
    pickerBedId: undefined,
    chooserOpen: false,
    requestedPlan: undefined,
    action: plan ?? model.action,
  }),
  draftCopied: (model) => ({ ...model, pickerBedId: undefined, chooserOpen: false, page: 'drafts' }),
  copyStarted: (model, { action, inPicker }) => ({
    ...model,
    bedDraftError: undefined,
    page: 'drafts',
    chooserOpen: inPicker || model.chooserOpen,
    action,
  }),
  correctionStarted: (model, { inspection }) => ({ ...model, inspection, activityReturn: undefined, page: 'drafts' }),
  correctionEditorClosed: (model) => ({ ...model, page: 'inspect' }),
  planRequested: (model, { date, title }) => ({
    ...model,
    requestedPlan: { date, title },
    pickerBedId: undefined,
    chooserOpen: true,
    page: 'drafts',
  }),
  requestedPlanCancelled: (model) => ({ ...model, requestedPlan: undefined }),
  requestedPlanOpened: (model, { action }) => ({ ...model, action, requestedPlan: undefined }),
  dialogOpened: (model, { action }) => ({ ...model, action }),
  dialogClosed: (model) => ({ ...model, action: undefined }),
  fullCalendarClosed: (model) => (model.action?.surface === 'full' ? { ...model, action: undefined } : model),
  draftActionsOpened: (model) => ({ ...model, draftActionsOpen: true }),
  draftActionsClosed: (model) => ({ ...model, draftActionsOpen: false }),
  discardAsked: (model, { run }) => ({ ...model, discard: { run } }),
  discardAnswered: (model) => ({ ...model, discard: undefined }),
};

// Each move's steps, by what is open: the first case that holds decides. A correction
// usually decides before a dialog; the phone's Back from a draft closes a dialog and stays.
const leaveTable: {
  [Move in LeaveMove]: readonly (readonly [keyof LeaveSituation | 'always', readonly LeaveStep[]])[];
} = {
  inspectPage: [
    ['correction', ['forms', 'correction', 'move']],
    ['dialog', ['forms', 'dialog', 'move']],
    ['always', ['move']],
  ],
  draftsPage: [
    ['dialog', ['forms', 'dialog', 'move']],
    ['always', ['move']],
  ],
  phoneRecap: [
    ['dialog', ['forms', 'dialog']],
    ['correction', ['forms', 'correction', 'move']],
    ['always', ['forms', 'saveDraft', 'move']],
  ],
  gardens: [
    ['correction', ['forms', 'saveDraft', 'correction', 'move']],
    ['always', ['forms', 'saveDraft', 'move']],
  ],
  calendar: [
    ['correction', ['forms', 'correction', 'actualState', 'saveDraft', 'dialog', 'move']],
    ['always', ['saveDraft', 'dialog', 'move']],
  ],
  newDraft: [
    ['correction', ['forms', 'correction', 'move']],
    ['always', ['move']],
  ],
  correctionClosed: [['always', ['forms', 'correction', 'actualState']]],
  // The shared prompt has asked about the forms before a Back or Forward reaches this check. The
  // correction's own dialog needs the correction, so it closes with it.
  browserCalendar: [
    ['correction', ['correction', 'actualState', 'dialog', 'move']],
    ['always', ['move']],
  ],
  // As choosing a garden from its list, the forms asked already.
  browserGarden: [
    ['correction', ['saveDraft', 'correction', 'move']],
    ['always', ['saveDraft', 'move']],
  ],
};

/** Where this garden's workspace starts: the page the address names, else the page the person came from. */
export function startingView(place: Place, previous: Place | undefined, gardenId: string): StartingView | undefined {
  return viewOf(place, gardenId) ?? (previous && viewOf(previous, gardenId));
}

/** The model a workspace opens with. On a phone the seedbed's address opens its screen; any other, the recap. */
export function startingModel(
  view: StartingView | undefined,
  { phone, today }: { phone: boolean; today: string },
): WorkspaceModel {
  return {
    page: view?.page ?? 'inspect',
    gardenView: view?.view ?? 'layout',
    inspection: { kind: 'empty', date: today },
    inspectionBed: undefined,
    activityReturn: undefined,
    inspectionCalendar: false,
    chooserOpen: false,
    pickerBedId: undefined,
    requestedPlan: undefined,
    phoneInspection: phone && view?.page === 'inspect' && view.view === 'seedbed' ? {} : undefined,
    phoneBedEdit: undefined,
    bedDraftError: undefined,
    action: undefined,
    draftActionsOpen: false,
    discard: undefined,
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
  model: Pick<WorkspaceModel, 'page' | 'gardenView' | 'action' | 'chooserOpen' | 'discard' | 'phoneInspection'>,
  around: WorkspaceAround,
): WorkspaceShown {
  const { page, action, chooserOpen, discard } = model;
  const { notes, fullOpen, correcting } = around;
  const standalonePlanner = action?.kind === 'plan' && !!around.draftId && (action.surface !== 'full' || fullOpen);
  const covered = notes || fullOpen || standalonePlanner;
  const phoneVisible = around.phone && !model.phoneInspection && page === 'inspect' && !covered;
  const overEditor = !!action || !!discard || chooserOpen;
  return {
    standalonePlanner,
    phoneVisible,
    inspectionVisible: page === 'inspect' && !phoneVisible && !covered,
    draftVisible: page === 'drafts' && !covered,
    choosingDraft: !around.correcting && (chooserOpen || !around.draftId),
    inline: action?.surface && inlineKinds.has(action.kind) ? action.surface : undefined,
    editorActive:
      around.active && !notes && !fullOpen && !around.busy && page === 'drafts' && !correcting && !overEditor,
    editorHidden: notes || fullOpen || overEditor,
    editorUnderneath:
      page === 'drafts' && model.gardenView === 'layout' && !chooserOpen && (!!around.draftId || correcting),
  };
}

/**
 * What the address says of the workspace: the page, Actual state's view (on a phone the seedbed
 * only while its screen is open: the recap has no view) and the draft open in the editor.
 */
export function addressOf(
  model: Pick<WorkspaceModel, 'page' | 'gardenView' | 'chooserOpen' | 'phoneInspection'>,
  around: Pick<WorkspaceAround, 'phone' | 'draftId' | 'correcting'>,
): Required<Pick<StartingView, 'page' | 'view'>> & Pick<StartingView, 'draftId'> {
  const { page } = model;
  const view = page === 'inspect' && !(around.phone && !model.phoneInspection) ? model.gardenView : 'layout';
  const draftId = page === 'drafts' && !model.chooserOpen && !around.correcting ? around.draftId : undefined;
  return { page, view, draftId };
}

/** What `move` does first, and in which order, with what is open now. See types/workspaceModel.ts, `LeaveStep`. */
export function leaveSteps(move: LeaveMove, situation: LeaveSituation): readonly LeaveStep[] {
  return leaveTable[move].find(([when]) => when === 'always' || situation[when])?.[1] ?? ['move'];
}

/** The screen an inspection opens on: the seedbed for seedbed work, else the layout. */
export function viewForInspection(inspection: GardenInspection): GardenWorkspaceView {
  return inspection.kind === 'seedbed' ||
    (inspection.kind === 'planned' && isSeedbedOnlyActivity(inspection.activity.activityType))
    ? 'seedbed'
    : 'layout';
}

// The bed an inspection is about, when it is about one area or one plant outcome.
function areaActivityBed(inspection: GardenInspection): BedFocus | undefined {
  const bedId = inspectedBedId(inspection);
  return bedId ? inspectionDocument(inspection)?.beds.find((bed) => bed.id === bedId) : undefined;
}

// The day Actual state shows, to go back to from an activity.
function dayOf({ inspection, gardenView, inspectionBed }: WorkspaceModel) {
  return { date: inspection.date, view: gardenView, bed: inspectionBed };
}

// What a place says of where this garden's workspace starts, when it is a page of this garden.
function viewOf(place: Place, gardenId: string): StartingView | undefined {
  if (place.screen !== 'garden' || place.gardenId !== gardenId) return undefined;
  return { page: place.page, view: place.view, draftId: place.draftId };
}

// A plant outcome names its bed; otherwise an activity about one area does.
function inspectedBedId(inspection: GardenInspection): string | undefined {
  if (inspection.kind === 'recorded' && inspection.record.plantOutcome) return inspection.record.bedId;
  const activity = inspection.kind === 'planned' || inspection.kind === 'recorded' ? inspection.activity : undefined;
  return activity?.areaId ? activity.bedId : undefined;
}
