import type { FrozenGroundWork, GroundWork, ProductUnit } from '../ground-work/groundWork';
import type { WorkItem } from '../work-calendar/taskWork';
import { areaPlanFromBed, savedRowPlan } from '../area-editor/areaPlan';
import type { Bed } from '../beds/bed';
import type { GardenDocument, SavedGarden } from '../gardens/gardenDocument';
import { plantSelectionKey } from '../planting/plantingPlan';
import { seedbedPlanLines } from '../seedbed/recordedSeedbed';
import type { SeedbedPlanLine } from '../seedbed/recordedSeedbed';
import { seedbedLinkKey } from '../seedbed/seedbed';
import type { Translator } from '../../shared/i18n/i18n';
import type { ActivityType, TaskDetails } from '../work-calendar/workModel';
import type { GreenManureCut, GreenManureCutInput } from './greenManurePlan';

export type Scope = { bedId?: string; areaId?: string };
export type ActivityChange = { facet: string; bed: string | null; area: string | null; before: unknown; after: unknown };
export type Suggestion = Scope & { type: ActivityType; changes?: ActivityChange[]; seedbedPlan?: SeedbedPlanLine[];
  ground?: GroundWork; groundWork?: FrozenGroundWork; preparationAreaChanges?: boolean; preparationFor?: string };

export type RelatedActivity = Suggestion & { id: string; title: string; date: string; status: string; sourceVersion: number;
  completedDate?: string; greenManureCut?: GreenManureCut };
export type ActivityReview = {
  base: GardenDocument;
  baseId: string | null;
  baseVersion: number;
  proposals: Suggestion[];
  related: RelatedActivity[];
  recorded?: boolean;
  greenManurePlanning?: boolean;
  bedPreparationAreaChanges?: boolean;
  replacementAreaPreparation?: boolean;
};
export type ScheduleRow = Omit<TaskDetails, 'gardenId'> & { areaId?: string; seedbedPlan?: SeedbedPlanLine[];
  greenManureCut?: GreenManureCutInput; greenManureSowing?: boolean;
  groundWorkId?: string; anchorChoice?: string; anchorDate?: string;
  preparation?: { tillOnly: true } | { productId: string; amount: string; unit: ProductUnit } };

export function orderSeedbedBeforeTransplants<T>(items: readonly T[], activityFor: (item: T) => Pick<Suggestion, 'type' | 'seedbedPlan'>): T[] {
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

const activityPhase: Record<ActivityType, number> = {
  layout: 0, prepare_ground: 0,
  seedbed_sowing: 1, planting: 1, transplant: 1, seedbed_loss: 1, seedbed_discard: 1,
  mulch: 2, apply_product: 3, care: 3, harvest: 4, other: 5,
};

export function orderDraftActivities<T>(items: readonly T[], activityFor: (item: T) => Suggestion) {
  return orderSeedbedBeforeTransplants(
    [...items].sort((a, b) => activityPhase[activityFor(a).type] - activityPhase[activityFor(b).type]),
    activityFor,
  );
}

export function draftActivityBed(activity: Suggestion) {
  if (activity.bedId || activity.type !== 'seedbed_sowing') return activity.bedId || '';
  const beds = new Set((activity.seedbedPlan ?? []).flatMap(line => line.sources.map(source => source.bedId)));
  return beds.size === 1 ? [...beds][0] : null;
}

export function scopeAreas(bed: Bed) {
  try {
    return areaPlanFromBed(bed).areas.map(({ id }) => id);
  } catch {
    return savedRowPlan(bed)?.areas.map(({ id }) => id) ?? [];
  }
}

export function scopeLabel(garden: GardenDocument, base: GardenDocument, { bedId, areaId }: Scope, t: Translator) {
  const bed = garden.beds.find(bed => bed.id === bedId);
  const former = base.beds.find(bed => bed.id === bedId);
  if (!bed && !former) return t('timeline.whole');
  const current = bed ? scopeAreas(bed).indexOf(areaId ?? '') + 1 : 0;
  const previous = former ? scopeAreas(former).indexOf(areaId ?? '') + 1 : 0;
  const label = bed?.name ?? former!.name;
  return current || previous ? `${label} · ${t('editor.areaNumber', { number: current || previous })}` : label;
}

export function scopedSeedbed(garden: GardenDocument, type: 'seedbed_sowing' | 'transplant', scope: Scope) {
  const lines = seedbedPlanLines(garden, type, scope.bedId);
  return scope.areaId ? lines.filter(line => line.sources.some(source => source.areaId === scope.areaId)) : lines;
}

const workKey = (change: ActivityChange) => JSON.stringify([change.facet === 'prepare-area' ? 'area' : change.facet, change.bed, change.area]);
const seedbedKey = (lines: SeedbedPlanLine[]) => JSON.stringify(lines.map(line => [
  line.plant.id, line.plant.cultivarId, line.planned, line.buffer,
  line.sources.map(source => [source.bedId, source.areaId, source.count]).sort(),
]).sort());

const groundWorkId = (row: Suggestion) => row.ground?.id ?? row.groundWork?.work.id;

export function activityKey(row: Suggestion) {
  const groundId = groundWorkId(row);
  return JSON.stringify([row.type, row.bedId, row.areaId, row.changes, row.seedbedPlan, ...(groundId ? [groundId] : [])]);
}

export function matchesActivityScope(proposal: Suggestion, scheduled: Suggestion) {
  if (proposal.type !== scheduled.type || (proposal.bedId || '') !== (scheduled.bedId || '') ||
    (proposal.areaId || '') !== (scheduled.areaId || '') || groundWorkId(proposal) !== groundWorkId(scheduled)) return false;
  if (proposal.type !== 'seedbed_sowing') return true;
  const crop = (lines: SeedbedPlanLine[] | undefined) => lines?.length === 1 ? plantSelectionKey(lines[0].plant) : undefined;
  return !!crop(proposal.seedbedPlan) && crop(proposal.seedbedPlan) === crop(scheduled.seedbedPlan);
}

function coversSowingAfterUnlink(proposed: SeedbedPlanLine[], saved: SeedbedPlanLine[], links: ReadonlySet<string>) {
  return proposed.every(({ plant, sources, buffer }) => {
    const cropKey = plantSelectionKey(plant);
    return saved.some(line => plantSelectionKey(line.plant) === cropKey && line.buffer === buffer &&
      line.sources.some(({ bedId, areaId }) => !links.has(seedbedLinkKey({ bedId, areaId, cropKey }))) &&
      sources.every(source => line.sources.some(savedSource =>
        savedSource.bedId === source.bedId && savedSource.areaId === source.areaId && savedSource.count >= source.count)));
  });
}

export function activitySuggestions(garden: SavedGarden, review: ActivityReview) {
  const pendingWork = new Set(review.related.filter(row => row.status === 'planned')
    .flatMap(row => (row.changes ?? []).map(workKey)));
  const transplants = scopedSeedbed(garden, 'transplant', {});
  const proposals = review.proposals.map(row => {
    if (row.type !== 'planting' || !row.changes?.some(change => change.after)) return row;
    const seedbedPlan = transplants.filter(line => line.sources.some(source => source.bedId === row.bedId && source.areaId === row.areaId));
    return seedbedPlan.length ? { ...row, type: 'transplant' as const, seedbedPlan } : row;
  });
  const changingDestinations = new Set(proposals.filter(row => row.type === 'transplant')
    .map(row => JSON.stringify([row.bedId, row.areaId])));
  for (const line of scopedSeedbed(garden, 'seedbed_sowing', {})) {
    const sources = line.sources.filter(source => changingDestinations.has(JSON.stringify([source.bedId, source.areaId])));
    const planned = line.buffer + sources.reduce((sum, source) => sum + source.count, 0);
    if (planned) proposals.push({ type: 'seedbed_sowing', seedbedPlan: [{ ...line, planned, sources }] });
  }
  const links = new Set(garden.seedbed?.links.map(seedbedLinkKey));
  const completedGreenManure = new Set(review.related.filter(row => row.greenManureCut && row.status === 'completed' && row.sourceVersion === garden.version)
    .map(row => JSON.stringify([row.bedId, row.areaId])));
  return proposals.filter(row => !row.changes?.some(change => pendingWork.has(workKey(change)))
    && (!['planting', 'mulch'].includes(row.type) || !completedGreenManure.has(JSON.stringify([row.bedId, row.areaId])))
    && (!row.seedbedPlan || !review.related.some(task => task.type === row.type && task.seedbedPlan
      && (((task.status === 'planned' || task.sourceVersion === garden.version) &&
        seedbedKey(task.seedbedPlan) === seedbedKey(row.seedbedPlan!)) ||
        (row.type === 'seedbed_sowing' && task.status === 'planned' &&
          coversSowingAfterUnlink(row.seedbedPlan!, task.seedbedPlan, links))))));
}

export function suggestionInstructions(row: Suggestion, garden: GardenDocument, base: GardenDocument, t: Translator) {
  if (row.type === 'layout') return row.changes?.length ? row.changes.map(change => {
    if (change.facet === 'composters') return t('composter.layoutChange');
    const scope = scopeLabel(garden, base, { bedId: change.bed ?? undefined, areaId: change.area ?? undefined }, t);
    if (change.facet === 'prepare-area') return t('timeline.layoutClear', { scope });
    if (change.before === null) return t('timeline.layoutAdd', { scope });
    if (change.after === null) return t('timeline.layoutRemove', { scope });
    return t('timeline.layoutAdjust', { scope });
  }).join('\n') : t('timeline.layoutInstructions');
  if (row.changes?.some(change => change.facet === 'crop' && change.after === null)) return t('timeline.clearPlanting');
  if (row.changes?.some(change => change.facet === 'mulch' && Array.isArray(change.after) && !change.after.length)) {
    return t('timeline.clearMulch');
  }
  return undefined;
}

const preparationItemPrefix = 'area-preparation:';

export function areaPreparationItem(item: WorkItem) {
  return item.id.startsWith(preparationItemPrefix);
}

export function preparationAreaWork(row: Suggestion, garden: GardenDocument, base: GardenDocument, t: Translator): WorkItem[] {
  return (row.changes ?? []).flatMap((change, index) => {
    const removesArea = change.facet === 'area' && change.after === null;
    if (!removesArea && change.facet !== 'prepare-area') return [];
    const scope = scopeLabel(garden, base, { bedId: change.bed ?? undefined, areaId: change.area ?? undefined }, t);
    return [{ id: `${preparationItemPrefix}${index}:${workKey(change)}`.slice(0, 128),
      text: t(removesArea ? 'timeline.layoutRemove' : 'timeline.layoutClear', { scope }), done: false }];
  });
}
