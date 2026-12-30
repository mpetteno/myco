/*
 * Changes that give a row of a plan draft another kind, place or seedbed, and the rows added
 * by hand. A transplant added by hand reserves its seedbed link until the row changes
 * again, so the seedbed plans the seedlings it needs.
 */

import type { ActivityType } from '@/domain/activities/activities';
import { draftActivityBed, scopedSeedbed } from '@/domain/activities/activityProposals';
import type { RelatedActivity, ActivityProposal } from '@/domain/activities/activityProposals';
import { rowProposal } from '@/domain/activities/draftActivities';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { isSeedbedActivityType, transplantCandidates } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import type { DraftPlanState } from '@/features/planning/types/draftPlan';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { DraftPlanner } from './plannerContext';

export type ScopeEdits = Pick<
  DraftPlanner,
  'changeScope' | 'chooseManualTransplant' | 'newDatedSowing' | 'showNewSowing' | 'planCutAgain'
> & { addActivity: () => void };

/** Moves rows to another kind, place or seedbed, and adds rows. */
export function useScopeEdits(plan: DraftPlanState, changeRow: DraftPlanner['changeRow']): ScopeEdits {
  const { t } = useI18n();
  const { garden, newRow, edit, focusAfterUpdate } = plan;

  function releaseManualTransplant(id: string) {
    edit({ type: 'manualTransplantReleased', id });
  }

  function chooseManualTransplant(
    row: DraftActivity,
    scope: ActivityProposal | Pick<ActivityProposal, 'bedId' | 'areaId'>,
    line?: SeedbedLine,
  ) {
    const cropKey = line && cropSelectionKey(line.crop);
    const destination = line?.sources[0];
    edit({
      type: 'manualTransplantChosen',
      id: row.id,
      link: destination && cropKey ? { bedId: destination.bedId, areaId: destination.areaId, cropKey } : undefined,
    });
    const next = newRow(
      {
        ...scope,
        type: 'transplant',
        areaId: destination?.areaId ?? scope.areaId,
        transplantCropKey: cropKey,
        seedbedLines: line ? [line] : [],
      },
      { automatic: false },
    );
    if (row.bedId !== next.bedId) focusAfterUpdate(row.id);
    changeRow(row.id, {
      ...next,
      id: row.id,
      plannedDate: row.plannedDate,
      notes: row.notes,
      workRecap: row.activityType === 'transplant' ? row.workRecap : next.workRecap,
      workItems: row.activityType === 'transplant' ? row.workItems : next.workItems,
      removedWork: row.activityType === 'transplant' ? row.removedWork : undefined,
    });
  }

  function changeScope(row: DraftActivity, type: ActivityType, nextBedId: string, areaId?: string) {
    const scope = {
      bedId: type === 'seedbed_sowing' ? undefined : nextBedId || undefined,
      areaId: type === 'seedbed_sowing' ? undefined : areaId,
    };
    if (type === 'transplant') {
      const options = nextBedId
        ? transplantCandidates(garden.beds.filter((bed) => bed.id === nextBedId)).filter(
            ({ sources: [source] }) => !areaId || source.areaId === areaId,
          )
        : [];
      const [only] = options;
      chooseManualTransplant(row, scope, options.length === 1 ? only : undefined);
      return;
    }
    releaseManualTransplant(row.id);
    const next = newRow(
      { ...scope, type, seedbedLines: isSeedbedActivityType(type) ? scopedSeedbed(garden, type, scope) : undefined },
      { automatic: false },
    );
    if (draftActivityBed(rowProposal(row)) !== draftActivityBed(rowProposal(next))) focusAfterUpdate(row.id);
    changeRow(row.id, {
      ...next,
      id: row.id,
      plannedDate: row.plannedDate,
      notes: row.notes,
      removedWork: undefined,
    });
  }

  function newDatedSowing(line: SeedbedLine, date = ''): DraftActivity {
    const row = newRow({ type: 'seedbed_sowing', seedbedLines: [line] }, { automatic: false });
    return { ...row, sowingBatchId: row.id, plannedDate: date };
  }

  function showNewSowing(row: DraftActivity) {
    focusAfterUpdate(row.id);
    edit({ type: 'rowAdded', row });
  }

  function addActivity() {
    const row = newRow({ type: 'other', bedId: plan.bedId }, { automatic: false });
    focusAfterUpdate(row.id);
    edit({ type: 'rowAdded', row });
  }

  function planCutAgain(row: RelatedActivity, cut: NonNullable<RelatedActivity['greenManureCut']>) {
    const id = crypto.randomUUID();
    focusAfterUpdate(id);
    edit({
      type: 'rowAdded',
      row: {
        id,
        bedId: row.bedId ?? '',
        areaId: row.areaId,
        activityType: 'mulch',
        title: row.title,
        notes: '',
        plannedDate: '',
        greenManureCut: cut,
        ...greenManureCutWork(cut.profile, t),
      },
    });
  }

  return { changeScope, chooseManualTransplant, newDatedSowing, showNewSowing, planCutAgain, addActivity };
}
