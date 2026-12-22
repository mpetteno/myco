/*
 * A crop as a plan holds it: a snapshot of the catalogue's plant, family and optional cultivar,
 * with their versions and recommended distances in cm, so that a later catalogue edit does not
 * change a saved plan. See docs/planting.md, "Persistence and geometry".
 */

import type { Catalogue, PlantType, PlantCultivar } from '@/domain/catalogue/catalogue';
import { DEFAULT_BORDER_DISTANCE_CM, effectiveCrop, validateBorderDistanceCm } from '@/domain/catalogue/catalogue';
import { MAX_ID_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { isObject } from '@/shared/types/isObject';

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

export function snapshotPlant(plant: PlantType, catalogue: Catalogue, cultivar?: PlantCultivar): PlantSnapshot {
  const family = catalogue.families.find((item) => item.id === plant.familyId);
  if (!family) throw new Error('The crop’s family is not in the catalogue.');
  const effective = effectiveCrop(plant, cultivar, family);
  return {
    ...(cultivar ? { cultivarId: cultivar.id, cultivarName: cultivar.name, cultivarVersion: cultivar.version } : {}),
    id: plant.id,
    name: plant.name,
    familyId: plant.familyId,
    familyName: family.name,
    typeVersion: plant.version,
    familyVersion: family.version,
    borderDistanceCm: effective.borderDistanceCm ?? DEFAULT_BORDER_DISTANCE_CM,
    plantSpacingCm: effective.plantSpacingCm,
    rowSpacingCm: effective.rowSpacingCm,
  };
}

/** Whether a value is a complete saved crop: its names, versions and recommended
 * distances, and its cultivar and border distance when it carries them. */
export function validPlantSnapshot(value: unknown): value is PlantSnapshot {
  if (!isObject(value)) return false;
  const { familyId, familyName, familyVersion, plantSpacingCm, rowSpacingCm, borderDistanceCm: border } = value;
  return (
    validCropIdentity(value) &&
    [familyId, familyName].every(referenceText) &&
    positiveInteger(familyVersion) &&
    [plantSpacingCm, rowSpacingCm].every(
      (n) => n === null || (typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER),
    ) &&
    (!('borderDistanceCm' in value) || (typeof border === 'number' && validateBorderDistanceCm(border) === null))
  );
}

/** Whether a value names a crop choice as a plant snapshot does. The database's valid_crop_identity checks the same. */
export function validCropIdentity(value: unknown): value is CropIdentity {
  return (
    isObject(value) &&
    [value.id, value.name].every(referenceText) &&
    positiveInteger(value.typeVersion) &&
    validCultivarReference(value)
  );
}

export const plantLabel = (plant: Pick<PlantSnapshot, 'name' | 'cultivarName'>): string =>
  plant.cultivarName ? `${plant.name} · ${plant.cultivarName}` : plant.name;

/** The key of a crop choice: its plant, with its cultivar if any. The database builds the same. */
export const plantSelectionKey = (plant: Pick<PlantSnapshot, 'id' | 'cultivarId'>): string =>
  plant.cultivarId ? `${plant.id}:${plant.cultivarId}` : plant.id;

const referenceText = (value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0 && value.trim().length <= MAX_ID_LENGTH;

const positiveInteger = (value: unknown): boolean =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

function validCultivarReference(plant: Readonly<Record<string, unknown>>): boolean {
  if (!['cultivarId', 'cultivarName', 'cultivarVersion'].some((key) => key in plant)) return true;
  return (
    typeof plant.cultivarId === 'string' &&
    plant.cultivarId.trim().length > 0 &&
    plant.cultivarId.length <= MAX_ID_LENGTH &&
    typeof plant.cultivarName === 'string' &&
    plant.cultivarName.trim().length > 0 &&
    plant.cultivarName.length <= MAX_NAME_LENGTH &&
    positiveInteger(plant.cultivarVersion)
  );
}
