import { areaPlanFromBed } from '../area-editor/areaPlan';
import type { PlanArea } from '../area-editor/areaPlan';
import { plantingWindow, regionalCalendar } from '../catalogue-reference/plantingCalendar';
import type { ReferenceData } from '../catalogue-reference/referenceModel';
import type { GardenDocument } from '../gardens/gardenDocument';
import type { GardenLocation } from '../gardens/gardenLocation';
import { plantSelectionKey } from '../planting/plantingPlan';
import { areaPlants } from '../suggestions/groundHistory';
import { emptySeedbed, establishmentMethods, setEstablishment } from './seedbed';
import type { DraftSeedbed, EstablishmentMethod } from './seedbed';

export const establishmentLabel = {
  direct: 'timeline.establishmentDirect', seedbed: 'timeline.establishmentSeedbed', transplant: 'timeline.establishmentTransplant',
} as const;

export function plantingArea(garden: GardenDocument, bedId: string, areaId: string) {
  const bed = garden.beds.find(bed => bed.id === bedId);
  if (!bed) return undefined;
  try { return (bed.areaPlan ?? areaPlanFromBed(bed)).areas.find(area => area.id === areaId); }
  catch { return undefined; }
}

export function areaEstablishment(area: PlanArea, bedId: string, seedbed: DraftSeedbed | undefined,
  location: GardenLocation | undefined, references: ReferenceData | null) {
  if (area.kind === 'unplanted' || area.purpose !== 'crop') return undefined;
  const plants = [...new Map(areaPlants(area).filter(plant => plant.id).map(plant => [plantSelectionKey(plant), plant])).entries()];
  if (!plants.length) return undefined;
  const cropKeys = plants.map(([key]) => key).sort();
  const profile = regionalCalendar(references, location)?.id;
  const documented = plants.map(([, plant]) => {
    const has = (activity: 'direct_sowing' | 'transplant' | 'seedbed_sowing') =>
      ['now', 'outside'].includes(plantingWindow(references, profile, plant, 1, [activity]).season);
    const methods: EstablishmentMethod[] = [];
    if (has('direct_sowing')) methods.push('direct');
    if (has('transplant')) methods.push(has('seedbed_sowing') ? 'seedbed' : 'transplant');
    return methods;
  });
  const recommended = establishmentMethods.filter(method => documented.every(methods => methods.includes(method)));
  const options = (area.kind === 'broadcast' ? ['direct'] as const : establishmentMethods)
    .filter(method => documented.every(methods => !methods.length || methods.includes(method) ||
      (method === 'transplant' && methods.includes('seedbed'))));
  const choice = seedbed?.establishment?.find(entry => entry.bedId === bedId && entry.areaId === area.id &&
    entry.cropKeys.length === cropKeys.length && cropKeys.every(key => entry.cropKeys.includes(key)));
  const links = cropKeys.map(cropKey => seedbed?.links.find(link => link.bedId === bedId && link.areaId === area.id && link.cropKey === cropKey));
  const legacyMethods = new Set(links.map(link => !link ? 'direct' : link.transplantOnly ? 'transplant' : 'seedbed'));
  const legacy = links.some(Boolean) && legacyMethods.size === 1 ? [...legacyMethods][0] : undefined;
  const mixed = !options.length || (!choice && links.some(Boolean) && legacyMethods.size > 1);
  const defaultMethod = !mixed && !choice && !legacy ? area.kind === 'broadcast' ? 'direct'
    : recommended.length === 1 ? recommended[0] : undefined : undefined;
  const method = !mixed ? choice?.method ?? legacy ?? defaultMethod : undefined;
  return { plants: plants.map(([, plant]) => plant), cropKeys, options, method, defaultMethod, mixed, broadcast: area.kind === 'broadcast' };
}

export function defaultDraftEstablishment(garden: GardenDocument, scopes: { bedId?: string; areaId?: string }[], references: ReferenceData | null) {
  let seedbed = garden.seedbed;
  for (const { bedId, areaId } of scopes) {
    if (!bedId || !areaId) continue;
    const area = plantingArea(garden, bedId, areaId);
    const setup = area && areaEstablishment(area, bedId, seedbed, garden.location, references);
    if (setup?.defaultMethod && setup.defaultMethod !== 'direct') seedbed = setEstablishment(seedbed ?? emptySeedbed, {
      bedId, areaId, cropKeys: setup.cropKeys, method: setup.defaultMethod,
    });
  }
  return seedbed;
}
