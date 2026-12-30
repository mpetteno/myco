/*
 * A crop as a plan holds it: a snapshot of the catalogue's crop, family and optional cultivar,
 * with their versions and recommended distances in cm, so that a later catalogue edit does not
 * change a saved plan. It may name the format planted (F1, grafted), which is a note: two
 * formats of a cultivar are the same crop choice. See docs/planting.md, "Persistence and geometry".
 */

import type { PlantCatalogue, Crop, PlantCultivar } from '@/domain/catalogue/catalogue';
import { DEFAULT_BORDER_DISTANCE_CM, effectiveCrop, validateBorderDistanceCm } from '@/domain/catalogue/catalogue';
import { offeredFormats } from '@/domain/catalogue/formats';
import { MAX_ID_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { EntryName } from '@/shared/i18n/i18n';
import { isObject } from '@/shared/types/isObject';

export type CropSnapshot = {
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
  /** The format planted, as the catalogue wrote it when it was chosen. Not part of the crop's identity. */
  readonly format?: string;
};

/** The fields that name a crop choice: the crop and its version, with its cultivar if any. A seedbed plant has only these. */
export type CropIdentity = Pick<
  CropSnapshot,
  'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'
>;

/** The crop's name for a message, which the screen words in the reader's language. */
export const cropEntryName = ({ id, name, typeVersion }: CropIdentity): EntryName => ({
  entity: 'crops',
  id,
  version: typeVersion,
  name,
});

export function snapshotCrop(crop: Crop, catalogue: PlantCatalogue, cultivar?: PlantCultivar): CropSnapshot {
  const family = catalogue.families.find((item) => item.id === crop.familyId);
  if (!family) throw new Error('The crop’s family is not in the catalogue.');
  const effective = effectiveCrop(crop, cultivar, family);
  return {
    ...(cultivar ? { cultivarId: cultivar.id, cultivarName: cultivar.name, cultivarVersion: cultivar.version } : {}),
    id: crop.id,
    name: crop.name,
    familyId: crop.familyId,
    familyName: family.name,
    typeVersion: crop.version,
    familyVersion: family.version,
    borderDistanceCm: effective.borderDistanceCm ?? DEFAULT_BORDER_DISTANCE_CM,
    plantSpacingCm: effective.plantSpacingCm,
    rowSpacingCm: effective.rowSpacingCm,
  };
}

/** Whether a value is a complete saved crop: its names, versions and recommended
 * distances, and its cultivar and border distance when it carries them. */
export function validCropSnapshot(value: unknown): value is CropSnapshot {
  if (!isObject(value)) return false;
  const { familyId, familyName, familyVersion, plantSpacingCm, rowSpacingCm, borderDistanceCm: border } = value;
  return (
    validCropIdentity(value) &&
    [familyId, familyName].every(storedOptionText) &&
    positiveInteger(familyVersion) &&
    [plantSpacingCm, rowSpacingCm].every(
      (spacing) =>
        spacing === null ||
        (typeof spacing === 'number' && Number.isFinite(spacing) && spacing > 0 && spacing <= Number.MAX_SAFE_INTEGER),
    ) &&
    (!('borderDistanceCm' in value) || (typeof border === 'number' && validateBorderDistanceCm(border) === null)) &&
    (!('format' in value) || validFormat(value.format))
  );
}

/** Whether a value names a crop choice as a crop snapshot does. The database's valid_crop_identity checks the same. */
export function validCropIdentity(value: unknown): value is CropIdentity {
  return (
    isObject(value) &&
    [value.id, value.name].every(storedOptionText) &&
    positiveInteger(value.typeVersion) &&
    validCultivarReference(value)
  );
}

/** The crop with the format planted, or with none. */
export function withFormat(crop: CropSnapshot, format: string | undefined): CropSnapshot {
  const { format: _former, ...rest } = crop;
  return format ? { ...rest, format } : rest;
}

/** The formats the catalogue offers for a crop choice: its cultivar's when it lists some, else its crop's. */
export function cropFormats(
  crop: Pick<CropSnapshot, 'id' | 'cultivarId'>,
  catalogue: PlantCatalogue,
): readonly string[] {
  return offeredFormats(
    catalogue.crops.find((item) => item.id === crop.id),
    catalogue.cultivars?.find((item) => item.id === crop.cultivarId),
  );
}

/** A crop's name followed by the format planted, for where one area's planting is named. */
export const nameWithFormat = (name: string, { format }: Pick<CropSnapshot, 'format'>): string =>
  format ? `${name} (${format})` : name;

export const cropLabel = (crop: Pick<CropSnapshot, 'name' | 'cultivarName'>): string =>
  crop.cultivarName ? `${crop.name} · ${crop.cultivarName}` : crop.name;

/** The key of a crop choice: the crop, with its cultivar if any. The database builds the same. */
export const cropSelectionKey = (crop: Pick<CropSnapshot, 'id' | 'cultivarId'>): string =>
  crop.cultivarId ? `${crop.id}:${crop.cultivarId}` : crop.id;

/** The crop a crop choice's key names, whatever its cultivar: the id `cropSelectionKey` was given. */
export const selectionCropId = (cropKey: string): string => cropKey.split(':')[0];

const storedOptionText = (value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0 && value.trim().length <= MAX_ID_LENGTH;

// A format is a name: 1 to 100 characters once trimmed, as the database's valid_plant_snapshot checks.
const validFormat = (value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0 && value.trim().length <= MAX_NAME_LENGTH;

const positiveInteger = (value: unknown): boolean =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

function validCultivarReference(crop: Readonly<Record<string, unknown>>): boolean {
  if (!['cultivarId', 'cultivarName', 'cultivarVersion'].some((key) => key in crop)) return true;
  return (
    typeof crop.cultivarId === 'string' &&
    crop.cultivarId.trim().length > 0 &&
    crop.cultivarId.length <= MAX_ID_LENGTH &&
    typeof crop.cultivarName === 'string' &&
    crop.cultivarName.trim().length > 0 &&
    crop.cultivarName.length <= MAX_NAME_LENGTH &&
    positiveInteger(crop.cultivarVersion)
  );
}
