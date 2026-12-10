import { areaPlanFromBed } from '../area-editor/areaPlan';
import type { PlanArea } from '../area-editor/areaPlan';
import { patternDraft } from '../area-editor/areaPlanV6';
import { rowPattern } from '../area-editor/rowPatternEdits';
import type { Bed, BedBounds } from '../beds/bed';
import type { GardenDocument } from '../gardens/gardenDocument';
import { plantSelectionKey } from '../planting/plantingPlan';
import { patternComponents } from '../planting/rowPattern';
import { seedbedLinkKey } from '../seedbed/seedbed';
import type { ActivityChange } from './draftActivityPlan';

const bounds = ({ xCm, yCm, widthCm, lengthCm }: BedBounds) => ({ xCm, yCm, widthCm, lengthCm });

function unifiedPlan(bed: Bed) {
  const plan = patternDraft(areaPlanFromBed(bed));
  return { ...plan, areas: plan.areas.map(area => area.kind === 'unplanted' ? { ...area, prepared: true as const } : area) };
}

function restoreCrop(area: PlanArea, previous?: PlanArea): PlanArea {
  const common = { id: area.id, name: area.name, ...bounds(area), mulch: area.mulch };
  if (!previous || previous.kind === 'unplanted') return { ...common, kind: 'unplanted', purpose: 'crop', prepared: true };
  const { id, name, xCm, yCm, widthCm, lengthCm, mulch, ...crop } = previous;
  return { ...common, ...crop };
}

function restoreAreas(bed: Bed, previous: Bed | undefined, changes: ActivityChange[]): Bed {
  const plan = unifiedPlan(bed);
  const areas = new Map<string, PlanArea>(plan.areas.map(area => [area.id, area]));
  const baseAreas = new Map(previous ? unifiedPlan(previous).areas.map(area => [area.id, area]) : []);
  for (const { facet, area: id, before, after } of changes) {
    if (!id) continue;
    const former = baseAreas.get(id);
    const current = areas.get(id);
    if (facet === 'area' || facet === 'prepare-area') {
      if (!former) areas.delete(id);
      else if (current) areas.set(id, { ...current, ...bounds(former) });
      else if (after === null) areas.set(id, former);
    } else if (current && facet === 'crop') {
      areas.set(id, restoreCrop(current, before === null ? undefined : former));
    } else if (current && facet === 'mulch') {
      areas.set(id, { ...current, mulch: former?.mulch ?? [] });
    }
  }
  const { plantingPlan: _planting, mulchPlan: _mulch, ...details } = bed;
  return { ...details, areaPlan: { ...plan, areas: [...areas.values()] } };
}

export function undoDraftActivityChanges(document: GardenDocument, base: GardenDocument, changes: ActivityChange[]): GardenDocument {
  if (!changes.length) return document;
  const beds = new Map(document.beds.map(bed => [bed.id, bed]));
  const baseBeds = new Map(base.beds.map(bed => [bed.id, bed]));
  const byBed = new Map<string, ActivityChange[]>();
  const checkSeedbedLinks = new Set<string>();
  for (const change of changes) {
    if (change.bed) byBed.set(change.bed, [...(byBed.get(change.bed) ?? []), change]);
  }
  for (const [id, edits] of byBed) {
    const former = baseBeds.get(id);
    let bed = beds.get(id);
    if (edits.some(change => change.facet === 'bed')) {
      if (!former) {
        beds.delete(id);
        checkSeedbedLinks.add(id);
        continue;
      }
      bed = bed ? { ...bed, ...bounds(former), name: former.name } : former;
    }
    if (!bed) continue;
    const areaEdits = edits.filter(change => change.area);
    if (areaEdits.length) {
      bed = restoreAreas(bed, former, areaEdits);
      checkSeedbedLinks.add(id);
    }
    beds.set(id, bed);
  }

  const seedbed = document.seedbed;
  const validLinks = new Set<string>();
  if (seedbed?.links.length) {
    for (const id of checkSeedbedLinks) {
      const bed = beds.get(id);
      for (const area of bed ? unifiedPlan(bed).areas : []) {
        if (area.kind !== 'rows') continue;
        for (const { plant } of patternComponents(rowPattern(area))) {
          validLinks.add(seedbedLinkKey({ bedId: id, areaId: area.id, cropKey: plantSelectionKey(plant) }));
        }
      }
    }
  }
  return {
    ...document, beds: [...beds.values()],
    dimensions: changes.some(change => change.facet === 'garden') ? base.dimensions : document.dimensions,
    ...(changes.some(change => change.facet === 'composters') ? { composters: base.composters ?? [] } : {}),
    ...(seedbed ? { seedbed: { ...seedbed, links: seedbed.links.filter(link => !checkSeedbedLinks.has(link.bedId) || validLinks.has(seedbedLinkKey(link))) } } : {}),
  };
}
