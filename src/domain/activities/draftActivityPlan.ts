/*
 * The work a draft still needs, as the planner lists it. The review is the answer of the database
 * function review_garden_draft, read as it arrives, so these types follow that function. A crop
 * that is transplanted gets a transplant in place of the planting, and work already scheduled is
 * not proposed again. See docs/activities.md, "Schedule a draft".
 */

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { FrozenGroundWork, GroundWork, ProductUnit } from '@/domain/layout/groundWork';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { seedbedPlanLines } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedPlanLine, SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import type { Translator } from '@/shared/i18n/i18n';

import type { GreenManureCut, GreenManureCutInput } from './greenManurePlan';
import { plantedPositions, positionsForCrop, transplantArea } from './transplantPositions';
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
    if (activity.type === 'transplant') {
      for (const { plant } of activity.seedbedPlan ?? []) {
        for (const sowing of sowingByCrop.get(plantSelectionKey(plant)) ?? []) ordered.add(sowing);
      }
    }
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

export function activitySuggestions(garden: SavedGarden, review: ActivityReview): Suggestion[] {
  const pendingWork = new Set(
    review.related.filter((row) => row.status === 'planned').flatMap((row) => (row.changes ?? []).map(workKey)),
  );
  const transplants = scopedSeedbed(garden, 'transplant', {});
  const proposals = review.proposals.flatMap((row): Suggestion[] => {
    if (row.type !== 'planting' || !row.changes?.some((change) => change.after)) return [row];
    const seedbedPlan = transplants.filter((line) =>
      line.sources.some((source) => source.bedId === row.bedId && source.areaId === row.areaId),
    );
    if (!seedbedPlan.length) return [row];
    const change = row.changes.find((change) => change.facet === 'crop');
    const pending = (change?.before as { pendingTransplantCropKeys?: readonly string[] } | null)
      ?.pendingTransplantCropKeys;
    const pattern = (change?.after as { pattern?: RowPattern } | null)?.pattern;
    const mixed = pattern && new Set(patternComponents(pattern).map(({ plant }) => plantSelectionKey(plant))).size > 1;
    const layout = transplantArea(garden, row);
    if (layout) {
      const { positions, legacy } = positionReservations(review, row);
      if (legacy) return [];
      const unavailable = new Set([...positions, ...plantedPositions(layout, transplantArea(review.base, row))]);
      return seedbedPlan.flatMap((line) => {
        const cropKey = plantSelectionKey(line.plant);
        if (!positionsForCrop(layout.points, cropKey).some((position) => !unavailable.has(position))) return [];
        return [
          {
            ...row,
            type: 'transplant',
            transplantCropKey: cropKey,
            seedbedPlan: [line],
            changes: row.changes?.map((change) =>
              change.facet === 'crop' ? { ...change, facet: 'transplant-positions', cropKey } : change,
            ),
          },
        ];
      });
    }
    if (seedbedPlan.length === 1 && !pending && !mixed) return [{ ...row, type: 'transplant', seedbedPlan }];
    return seedbedPlan.flatMap((line) => {
      const cropKey = plantSelectionKey(line.plant);
      if (pending && !pending.includes(cropKey)) return [];
      return [
        {
          ...row,
          type: 'transplant',
          transplantCropKey: cropKey,
          seedbedPlan: [line],
          changes: row.changes?.map((change) =>
            change.facet === 'crop' ? { ...change, facet: 'transplant-crop', cropKey } : change,
          ),
        },
      ];
    });
  });
  const changingDestinations = new Set(
    [
      ...proposals.filter((row) => row.type === 'transplant'),
      ...review.related.filter(
        (row) =>
          row.status === 'planned' && row.changes?.some((change) => change.transplantBatch?.source === 'seedbed'),
      ),
    ].map((row) => JSON.stringify([row.bedId, row.areaId])),
  );
  const partiallyPlanted = new Map(
    review.proposals.flatMap((proposal) =>
      (proposal.changes ?? []).flatMap((change) => {
        const pending = (change.before as { pendingTransplantCropKeys?: readonly string[] } | null)
          ?.pendingTransplantCropKeys;
        return change.facet === 'crop' && pending
          ? [[JSON.stringify([change.bed, change.area]), new Set(pending)] as const]
          : [];
      }),
    ),
  );
  const managed = garden.seedbed?.links.filter((link) => link.sowingManagedInPlanner && !link.transplantOnly) ?? [];
  const managedSowings = new Set(managed.map(seedbedLinkKey));
  const managedCrops = new Set(managed.map((link) => link.cropKey));
  const savedSowings = review.related.filter(
    (row) => row.type === 'seedbed_sowing' && (row.status === 'planned' || row.status === 'completed'),
  );
  const savedDestinations = new Set(
    savedSowings.flatMap((row) =>
      (row.seedbedPlan ?? []).flatMap(({ plant, sources }) =>
        sources.map((source) => seedbedLinkKey({ ...source, cropKey: plantSelectionKey(plant) })),
      ),
    ),
  );
  for (const line of scopedSeedbed(garden, 'seedbed_sowing', {})) {
    const cropKey = plantSelectionKey(line.plant);
    const destinations = line.sources.filter((source) => {
      const scope = JSON.stringify([source.bedId, source.areaId]);
      return (
        (partiallyPlanted.get(scope)?.has(cropKey) ?? true) &&
        (changingDestinations.has(scope) || managedSowings.has(seedbedLinkKey({ ...source, cropKey })))
      );
    });
    const sources = managedCrops.has(cropKey)
      ? destinations.filter((source) => !savedDestinations.has(seedbedLinkKey({ ...source, cropKey })))
      : destinations;
    if (destinations.length && !sources.length) continue;
    const planned = line.buffer + sources.reduce((sum, source) => sum + source.count, 0);
    if (planned) proposals.push({ type: 'seedbed_sowing', seedbedPlan: [{ ...line, planned, sources }] });
  }
  const links = new Set(garden.seedbed?.links.map(seedbedLinkKey));
  const completedGreenManure = new Set(
    review.related
      .filter((row) => row.greenManureCut && row.status === 'completed' && row.sourceVersion === garden.version)
      .map((row) => JSON.stringify([row.bedId, row.areaId])),
  );
  return proposals.filter(
    (row) =>
      !row.changes?.some(
        (change) =>
          change.facet !== 'transplant-positions' &&
          (pendingWork.has(workKey(change)) ||
            (change.facet === 'transplant-crop' &&
              pendingWork.has(workKey({ ...change, facet: 'crop', cropKey: undefined })))),
      ) &&
      (!['planting', 'mulch'].includes(row.type) ||
        !completedGreenManure.has(JSON.stringify([row.bedId, row.areaId]))) &&
      (!row.seedbedPlan ||
        !review.related.some(
          (task) =>
            task.type === row.type &&
            task.seedbedPlan &&
            (((task.status === 'planned' || (task.status === 'completed' && task.sourceVersion === garden.version)) &&
              !row.changes?.some((change) => change.facet === 'transplant-positions') &&
              seedbedKey(task.seedbedPlan) === seedbedKey(row.seedbedPlan!)) ||
              (row.type === 'seedbed_sowing' &&
                task.status === 'planned' &&
                coversSowingAfterUnlink(row.seedbedPlan!, task.seedbedPlan, links))),
        )),
  );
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

const workKey = (change: ActivityChange) =>
  JSON.stringify([change.facet === 'prepare-area' ? 'area' : change.facet, change.bed, change.area, change.cropKey]);

// A buffered sowing still covers the same transplant target if the catalogue rate later changes.
const seedbedKey = (lines: readonly SeedbedPlanLine[]) =>
  JSON.stringify(
    // oxlint-disable-next-line typescript/require-array-sort-compare -- the order only has to be stable, so the default string order is enough
    lines
      .map((line) => [
        line.plant.id,
        line.plant.cultivarId,
        line.buffer,
        // oxlint-disable-next-line typescript/require-array-sort-compare -- the order only has to be stable, so the default string order is enough
        line.sources.map((source) => [source.bedId, source.areaId, source.transplantTarget ?? source.count]).sort(),
      ])
      .sort(),
  );

const groundWorkId = (row: Suggestion) => row.ground?.id ?? row.groundWork?.work.id;

function coversSowingAfterUnlink(
  proposed: readonly SeedbedPlanLine[],
  saved: readonly SeedbedPlanLine[],
  links: ReadonlySet<string>,
) {
  return proposed.every(({ plant, sources, buffer }) => {
    const cropKey = plantSelectionKey(plant);
    return saved.some(
      (line) =>
        plantSelectionKey(line.plant) === cropKey &&
        line.buffer === buffer &&
        line.sources.some(({ bedId, areaId }) => !links.has(seedbedLinkKey({ bedId, areaId, cropKey }))) &&
        sources.every((source) =>
          line.sources.some(
            (savedSource) =>
              savedSource.bedId === source.bedId &&
              savedSource.areaId === source.areaId &&
              (savedSource.transplantTarget ?? savedSource.count) >= source.count,
          ),
        ),
    );
  });
}
