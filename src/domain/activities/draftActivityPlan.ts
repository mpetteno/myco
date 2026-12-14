/*
 * The work a draft still needs, as the planner lists it. The review is the answer of the database
 * function review_garden_draft, read as it arrives, so these types follow that function. A crop
 * that is transplanted gets a transplant in place of the planting, and work already scheduled is
 * not proposed again. See docs/activities.md, "Schedule a draft".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { FrozenGroundWork, GroundWork, ProductUnit } from '@/domain/layout/groundWork';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { seedbedPlanLines } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedPlanLine, SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import type { Translator } from '@/shared/i18n/i18n';

import type { GreenManureCut, GreenManureCutInput } from './greenManurePlan';
import type { TransplantBatch } from './transplantPositions';
import type { ActivityType, TaskDetails } from './workModel';

export type Scope = { readonly bedId?: string; readonly areaId?: string };

export type ActivityChange = {
  readonly facet: string;
  readonly bed: string | null;
  readonly area: string | null;
  readonly before: unknown;
  readonly after: unknown;
  readonly cropKey?: string;
  readonly transplantBatch?: TransplantBatch;
};

export type Suggestion = Scope & {
  readonly type: ActivityType;
  readonly changes?: readonly ActivityChange[];
  readonly seedbedPlan?: readonly SeedbedPlanLine[];
  readonly transplantCropKey?: string;
  readonly transplantBatch?: TransplantBatch;
  readonly sowingBatchId?: string;
  readonly ground?: GroundWork;
  readonly groundWork?: FrozenGroundWork;
  readonly preparationAreaChanges?: boolean;
  readonly preparationFor?: string;
};

export type RelatedActivity = Suggestion & {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly status: string;
  readonly sourceVersion: number;
  readonly completedDate?: string;
  readonly greenManureCut?: GreenManureCut;
  readonly completedTransplantPositions?: readonly string[];
  readonly completedTransplantSeedbedCount?: number;
};

export type ActivityReview = {
  readonly base: GardenDocument;
  readonly baseId: string | null;
  readonly baseVersion: number;
  readonly proposals: readonly Suggestion[];
  readonly related: readonly RelatedActivity[];
  readonly recorded?: boolean;
  readonly transplantReservations: readonly (Scope & {
    readonly id: string;
    readonly changes?: readonly ActivityChange[];
  })[];
};

export type ScheduleRow = Omit<TaskDetails, 'gardenId'> & {
  readonly areaId?: string;
  readonly seedbedPlan?: readonly SeedbedPlanLine[];
  readonly sowingBatchId?: string;
  readonly transplantCropKey?: string;
  readonly transplantBatch?: TransplantBatch;
  readonly greenManureCut?: GreenManureCutInput;
  readonly greenManureSowing?: boolean;
  readonly groundWorkId?: string;
  readonly anchorChoice?: string;
  readonly anchorDate?: string;
  readonly preparation?:
    | { readonly tillOnly: true }
    | { readonly productId: string; readonly amount: string; readonly unit: ProductUnit };
};

const activityPhase: Record<ActivityType, number> = {
  planting: 0,
  transplant: 0,
  seedbed_sowing: 1,
  layout: 2,
  prepare_ground: 2,
  seedbed_loss: 3,
  seedbed_discard: 3,
  mulch: 4,
  apply_product: 5,
  care: 5,
  harvest: 6,
  other: 7,
};

/** Where `activityKey` puts the seedbed lines of a proposal that has no transplant crop. */
export const ACTIVITY_KEY_SEEDBED_PLAN_INDEX = 4;

export function orderSeedbedBeforeTransplants<T>(
  items: readonly T[],
  activityFor: (item: T) => Pick<Suggestion, 'type' | 'seedbedPlan'>,
): T[] {
  const sowingByCrop = new Map<string, T[]>();
  for (const item of items) {
    const activity = activityFor(item);
    if (activity.type !== 'seedbed_sowing') continue;
    for (const { plant } of activity.seedbedPlan ?? []) {
      const crop = plantSelectionKey(plant);
      const sowing = sowingByCrop.get(crop) ?? [];
      sowing.push(item);
      sowingByCrop.set(crop, sowing);
    }
  }
  const ordered = new Set<T>();
  for (const item of items) {
    const activity = activityFor(item);
    if (activity.type === 'transplant')
      for (const sowing of (activity.seedbedPlan ?? []).flatMap(
        ({ plant }) => sowingByCrop.get(plantSelectionKey(plant)) ?? [],
      ))
        ordered.add(sowing);
    ordered.add(item);
  }
  return [...ordered];
}

export function orderDraftActivities<T>(items: readonly T[], activityFor: (item: T) => Suggestion): T[] {
  function phase(activity: Suggestion) {
    const clearsCrop =
      activity.type === 'planting' &&
      activity.changes?.some((change) => change.facet === 'crop' && change.after === null);
    return activityPhase[clearsCrop ? 'layout' : activity.type];
  }
  return [...items].sort((a, b) => phase(activityFor(a)) - phase(activityFor(b)));
}

/** '' is the whole garden; null is a seedbed sowing that does not feed exactly one bed. */
export function draftActivityBed(activity: Suggestion): string | null {
  if (activity.bedId || activity.type !== 'seedbed_sowing') return activity.bedId || '';
  const beds = new Set((activity.seedbedPlan ?? []).flatMap((line) => line.sources.map((source) => source.bedId)));
  return beds.size === 1 ? [...beds][0] : null;
}

export function scopeAreas(bed: Bed): string[] {
  return areaPlanFromBed(bed).areas.map(({ id }) => id);
}

export function scopeLabel(
  garden: GardenDocument,
  base: GardenDocument,
  { bedId, areaId }: Scope,
  t: Translator,
): string {
  const bed = garden.beds.find((bed) => bed.id === bedId) ?? base.beds.find((bed) => bed.id === bedId);
  if (!bed) return t('timeline.whole');
  const area = activityAreaLabel(garden, base, { bedId, areaId }, t);
  return area ? `${bed.name} · ${area}` : bed.name;
}

export function activityAreaLabel(
  garden: GardenDocument,
  base: GardenDocument,
  { bedId, areaId }: Scope,
  t: Translator,
): string | undefined {
  if (!areaId) return;
  for (const document of [garden, base]) {
    const bed = document.beds.find((bed) => bed.id === bedId);
    const number = bed ? scopeAreas(bed).indexOf(areaId) + 1 : 0;
    if (number) return t('editor.areaNumber', { number });
  }
}

export function scopedSeedbed(garden: GardenDocument, type: SeedbedPlanType, scope: Scope): SeedbedPlanLine[] {
  const lines = seedbedPlanLines(garden, type, scope.bedId);
  return scope.areaId ? lines.filter((line) => line.sources.some((source) => source.areaId === scope.areaId)) : lines;
}

/** Identifies a proposal across reviews. The planner saves its unscheduled rows in the browser under this key. */
export function activityKey(row: Suggestion): string {
  if (row.transplantCropKey) return JSON.stringify([row.type, row.bedId, row.areaId, row.transplantCropKey]);
  const groundId = groundWorkId(row);
  return JSON.stringify([
    row.type,
    row.bedId,
    row.areaId,
    row.changes,
    row.seedbedPlan,
    ...(groundId ? [groundId] : []),
  ]);
}

export function matchesActivityScope(proposal: Suggestion, scheduled: Suggestion): boolean {
  if (
    proposal.type !== scheduled.type ||
    (proposal.bedId || '') !== (scheduled.bedId || '') ||
    (proposal.areaId || '') !== (scheduled.areaId || '') ||
    groundWorkId(proposal) !== groundWorkId(scheduled)
  )
    return false;
  const crop = (lines: readonly SeedbedPlanLine[] | undefined) =>
    lines?.length === 1 ? plantSelectionKey(lines[0].plant) : undefined;
  if (proposal.type === 'transplant' && (proposal.transplantCropKey || scheduled.transplantCropKey)) {
    return (
      (proposal.transplantCropKey ?? crop(proposal.seedbedPlan)) ===
      (scheduled.transplantCropKey ?? crop(scheduled.seedbedPlan))
    );
  }
  if (proposal.type !== 'seedbed_sowing') return true;
  return !!crop(proposal.seedbedPlan) && crop(proposal.seedbedPlan) === crop(scheduled.seedbedPlan);
}

export function positionReservations(
  review: ActivityReview,
  scope: Scope,
  exceptId?: string,
): { positions: readonly string[]; legacy: boolean } {
  const changes = review.transplantReservations.flatMap((row) =>
    row.id === exceptId
      ? []
      : (row.changes ?? []).filter((change) => change.bed === scope.bedId && change.area === scope.areaId),
  );
  return {
    positions: changes.flatMap((change) => change.transplantBatch?.positions ?? []),
    legacy: changes.some((change) => !change.transplantBatch),
  };
}

export function suggestionInstructions(
  row: Suggestion,
  garden: GardenDocument,
  base: GardenDocument,
  t: Translator,
): string | undefined {
  if (row.type === 'layout')
    return row.changes?.length
      ? row.changes
          .map((change) => {
            if (change.facet === 'composters') return t('composter.layoutChange');
            const scope = scopeLabel(
              garden,
              base,
              { bedId: change.bed ?? undefined, areaId: change.area ?? undefined },
              t,
            );
            if (change.facet === 'prepare-area') return t('timeline.layoutClear', { scope });
            if (change.before === null) return t('timeline.layoutAdd', { scope });
            if (change.after === null) return t('timeline.layoutRemove', { scope });
            return t('timeline.layoutAdjust', { scope });
          })
          .join('\n')
      : t('timeline.layoutInstructions');
  if (row.changes?.some((change) => change.facet === 'crop' && change.after === null))
    return t('timeline.clearPlanting');
  if (row.changes?.some((change) => change.facet === 'mulch' && Array.isArray(change.after) && !change.after.length)) {
    return t('timeline.clearMulch');
  }
  return undefined;
}

const groundWorkId = (row: Suggestion) => row.ground?.id ?? row.groundWork?.work.id;
