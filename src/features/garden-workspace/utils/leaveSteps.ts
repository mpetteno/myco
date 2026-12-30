/*
 * What a move that leaves something does first in the garden workspace, and in which order:
 * one row for each move, by what is open. useWorkspaceSteps.ts takes the steps one after the
 * other. The types are in types/workspaceModel.ts.
 */

import type { LeaveMove, LeaveSituation, LeaveStep } from '@/features/garden-workspace/types/workspaceModel';

// Each move's steps, by what is open: the first case that holds decides. A correction
// usually decides before a dialog; the phone's Back from a draft closes a dialog and stays.
const leaveTable: {
  [Move in LeaveMove]: readonly (readonly [keyof LeaveSituation | 'always', readonly LeaveStep[]])[];
} = {
  actualStatePage: [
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

/** What `move` does first, and in which order, with what is open now. See types/workspaceModel.ts, `LeaveStep`. */
export function leaveSteps(move: LeaveMove, situation: LeaveSituation): readonly LeaveStep[] {
  return leaveTable[move].find(([when]) => when === 'always' || situation[when])?.[1] ?? ['move'];
}
