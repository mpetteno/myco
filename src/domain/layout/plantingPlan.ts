/*
 * A crop as a plan holds it: a snapshot of the catalogue's plant, family and optional cultivar,
 * with their versions and recommended distances in cm, so that a later catalogue edit does not
 * change a saved plan. Also the limits of a bed's rows: 20,000 plants, as in the database.
 * See docs/planting.md, "Persistence and geometry".
 */

import type { Catalogue, CompanionVerdict, PlantType, PlantCultivar } from '@/domain/catalogue/catalogue';
import {
  DEFAULT_BORDER_DISTANCE_CM,
  effectiveSpacing,
  effectiveCultivar,
  validateBorderDistanceCm,
} from '@/domain/catalogue/catalogue';
import { MAX_ID_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';

import { GRID_SIZE_CM } from './garden';

export const DEFAULT_AREA_ROWS = 2;

/** The row spacing of a crop the catalogue gives none for: the closest rows the grid allows. */
export const FALLBACK_ROW_SPACING_CM = GRID_SIZE_CM;

export const MAX_PREVIEW_PLANTS = 20000;

/** An area never has more rows than a plan has plants. */
export const MAX_AREA_ROWS = MAX_PREVIEW_PLANTS;

export type RowDirection = 'width' | 'length';

export type PlantSnapshot = {
  readonly id: string;
  readonly name: string;
  readonly familyId: string;
  readonly familyName: string;
  readonly typeVersion: number;
  readonly familyVersion: number;
  readonly plantSpacingCm: number | null;
  readonly rowSpacingCm: number | null;
  readonly borderDistanceCm?: number;
  readonly cultivarId?: string;
  readonly cultivarName?: string;
  readonly cultivarVersion?: number;
};

/** The fields that name a crop choice: the crop and its version, with its cultivar if any. A seedbed plant has only these. */
export type CropIdentity = Pick<
  PlantSnapshot,
  'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'
>;

export type PlantingAdvice = {
  readonly firstAreaId: string;
  readonly secondAreaId: string;
  readonly relationship: CompanionVerdict;
  readonly notes: string;
  readonly firstPlant?: PlantSnapshot;
  readonly secondPlant?: PlantSnapshot;
};

export type PlantPoint = {
  readonly xCm: number;
  readonly yCm: number;
  readonly areaIndex: number;
  readonly rowIndex: number;
  readonly positionId?: string;
  readonly componentId?: string;
  readonly plant?: PlantSnapshot;
  readonly colorKey?: string;
  readonly cropColorIndex?: number;
};

export const defaultRowDirection = (bed: { widthCm: number; lengthCm: number }): RowDirection =>
  bed.widthCm >= bed.lengthCm ? 'width' : 'length';

export function snapshotPlant(plant: PlantType, catalogue: Catalogue, cultivar?: PlantCultivar): PlantSnapshot {
  const family = catalogue.families.find((item) => item.id === plant.familyId)!;
  const effective = effectiveCultivar(plant, cultivar);
  return {
    ...(cultivar ? { cultivarId: cultivar.id, cultivarName: cultivar.name, cultivarVersion: cultivar.version } : {}),
    id: plant.id,
    name: plant.name,
    familyId: plant.familyId,
    familyName: family.name,
    typeVersion: plant.version,
    familyVersion: family.version,
    borderDistanceCm: effective.borderDistanceCm ?? DEFAULT_BORDER_DISTANCE_CM,
    ...effectiveSpacing(effective, catalogue.families),
  };
}

/** Whether a value is a complete saved crop: its names, versions and recommended
 * distances, and its cultivar and border distance when it carries them. */
export function validPlantSnapshot(value: unknown): value is PlantSnapshot {
  if (!validCropIdentity(value)) return false;
  const plant = value as PlantSnapshot;
  return (
    [plant.familyId, plant.familyName].every(referenceText) &&
    Number.isSafeInteger(plant.familyVersion) &&
    plant.familyVersion > 0 &&
    [plant.plantSpacingCm, plant.rowSpacingCm].every(
      (n) => n === null || (Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER),
    ) &&
    (!('borderDistanceCm' in plant) || validateBorderDistanceCm(plant.borderDistanceCm!) === null)
  );
}

/** Whether a value names a crop choice as a plant snapshot does. The database's valid_crop_identity checks the same. */
export function validCropIdentity(value: unknown): value is CropIdentity {
  if (!value || typeof value !== 'object') return false;
  const plant = value as CropIdentity;
  return (
    [plant.id, plant.name].every(referenceText) &&
    Number.isSafeInteger(plant.typeVersion) &&
    plant.typeVersion > 0 &&
    validCultivarReference(plant)
  );
}

export const plantLabel = (plant: Pick<PlantSnapshot, 'name' | 'cultivarName'>): string =>
  plant.cultivarName ? `${plant.name} · ${plant.cultivarName}` : plant.name;

/** The key of a crop choice: its plant, with its cultivar if any. The database builds the same. */
export const plantSelectionKey = (plant: Pick<PlantSnapshot, 'id' | 'cultivarId'>): string =>
  plant.cultivarId ? `${plant.id}:${plant.cultivarId}` : plant.id;

const referenceText = (value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0 && value.trim().length <= MAX_ID_LENGTH;

function validCultivarReference(plant: CropIdentity): boolean {
  if (!['cultivarId', 'cultivarName', 'cultivarVersion'].some((key) => key in plant)) return true;
  return (
    typeof plant.cultivarId === 'string' &&
    plant.cultivarId.trim().length > 0 &&
    plant.cultivarId.length <= MAX_ID_LENGTH &&
    typeof plant.cultivarName === 'string' &&
    plant.cultivarName.trim().length > 0 &&
    plant.cultivarName.length <= MAX_NAME_LENGTH &&
    Number.isSafeInteger(plant.cultivarVersion) &&
    plant.cultivarVersion! >= 1
  );
}
