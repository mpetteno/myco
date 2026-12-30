/*
 * The names of what grows in an area, for its label on a drawing: the crops first, as the
 * label must always say the crop, and the cultivars apart, each with the format planted, for
 * where there is room. An area with nothing in the ground, or whose crop is not chosen yet, has
 * no names. An area planted in turns is marked.
 * See docs/planting.md, "Names on the drawing".
 */

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { plantedPatternComponents } from '@/domain/layout/rowPattern';

import type { CatalogueText } from './catalogueTranslation';

/**
 * The crops of an area, each once in pattern order, and their cultivars and formats when they are
 * all of one crop: "San Marzano · F1", or the format alone for a crop planted without a cultivar.
 */
export type AreaPlantNames = {
  readonly crops: readonly string[];
  readonly cultivars: string;
  /** Whether the area is planted a part at a time, which its label marks. */
  readonly inTurns?: true;
};

/** Before the name of an area planted in turns, and never on a line of its own: the space does not break. */
export const TURNS_MARK = '↻\u00a0';

const none: AreaPlantNames = { crops: [], cultivars: '' };

export function areaPlantNames(area: PlanArea, { field, seed }: CatalogueText): AreaPlantNames {
  if (area.kind === 'unplanted') return none;
  if (area.kind === 'broadcast' && area.sowing.kind === 'mixture') {
    const mixture = seed(area.sowing);
    return mixture ? { crops: [mixture], cultivars: '' } : none;
  }
  const chosen = grownCrops(area).filter((crop) => crop.id);
  const crops = [
    ...new Set(chosen.map((crop) => field('crops', { id: crop.id, version: crop.typeVersion }, 'name', crop.name))),
  ];
  const cultivars = [
    ...new Set(
      chosen.map((crop) => [cultivarName(crop, field), crop.format].filter(Boolean).join(' · ')).filter(Boolean),
    ),
  ];
  return {
    crops,
    cultivars: crops.length === 1 ? cultivars.join(' + ') : '',
    ...(area.kind === 'rows' && area.succession && { inTurns: true }),
  };
}

// The crops of an area, sown or still standing in its rows.
function grownCrops(area: PlanArea): readonly CropSnapshot[] {
  if (area.kind === 'rows')
    return plantedPatternComponents(area.pattern, area.occupiedPlantPositions).map((entry) => entry.crop);
  return area.kind === 'broadcast' && area.sowing.kind === 'crop' ? [area.sowing.crop] : [];
}

const cultivarName = (crop: CropSnapshot, field: CatalogueText['field']): string =>
  crop.cultivarId && crop.cultivarName
    ? field('plant_cultivars', { id: crop.cultivarId, version: crop.cultivarVersion }, 'name', crop.cultivarName)
    : '';
