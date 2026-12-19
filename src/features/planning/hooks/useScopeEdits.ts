/*
 * Changes that give a row of a plan draft another kind, place or seedbed, and the rows added
 * by hand. A transplant added by hand reserves its seedbed link until the row changes
 * again, so the seedbed plans the seedlings it needs.
 */

import { draftActivityBed, scopedSeedbed } from '@/domain/activities/draftActivityPlan';
import type { RelatedActivity, Suggestion } from '@/domain/activities/draftActivityPlan';
import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import { rowActivity } from '@/domain/activities/plannerRows';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import type { ActivityType } from '@/domain/activities/workModel';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { isSeedbedPlanType, transplantCandidates } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';
import type { Plan } from '@/features/planning/types/planDraftTypes';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { Planner } from './plannerContext';

export type ScopeEdits = Pick<
  Planner,
  'changeScope' | 'chooseManualTransplant' | 'newDatedSowing' | 'showNewSowing' | 'planCutAgain'
> & { addActivity: () => void };

/** Moves rows to another kind, place or seedbed, and adds rows. */
export function useScopeEdits(plan: Plan, changeRow: Planner['changeRow']): ScopeEdits {
  // The React Compiler cannot compile this: it refers to a function above its declaration.
  'use no memo';
  const { t } = useI18n();
  const { garden, newRow, edit, focusAfterUpdate } = plan;

  function changeScope(row: PlannerRow, type: ActivityType, nextBedId: string, areaId?: string) {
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
      { ...scope, type, seedbedPlan: isSeedbedPlanType(type) ? scopedSeedbed(garden, type, scope) : undefined },
      { automatic: false },
    );
    if (draftActivityBed(rowActivity(row)) !== draftActivityBed(rowActivity(next))) focusAfterUpdate(row.id);
    changeRow(row.id, { ...next, id: row.id, plannedDate: row.plannedDate, notes: row.notes });
  }

  function releaseManualTransplant(id: string) {
    edit({ type: 'manualTransplantReleased', id });
  }

  function chooseManualTransplant(
    row: PlannerRow,
    scope: Suggestion | Pick<Suggestion, 'bedId' | 'areaId'>,
    line?: SeedbedPlanLine,
  ) {
    const cropKey = line && plantSelectionKey(line.crop);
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
        seedbedPlan: line ? [line] : [],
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
    });
  }

  function newDatedSowing(line: SeedbedPlanLine, date = ''): PlannerRow {
    const row = newRow({ type: 'seedbed_sowing', seedbedPlan: [line] }, { automatic: false });
    return { ...row, sowingBatchId: row.id, plannedDate: date };
  }

  function showNewSowing(row: PlannerRow) {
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
