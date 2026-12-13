import type { Catalogue, PlantType, PlantCultivar } from '@/features/catalogue/catalogue';
import {
  DEFAULT_BORDER_DISTANCE_CM,
  effectiveSpacing,
  effectiveCultivar,
  validateBorderDistanceCm,
} from '@/features/catalogue/catalogue';

export const DEFAULT_AREA_ROWS = 2;
export const MAX_PREVIEW_PLANTS = 20000;
export type RowDirection = 'width' | 'length';
export type PlantSnapshot = {
  id: string;
  name: string;
  familyId: string;
  familyName: string;
  typeVersion: number;
  familyVersion: number;
  plantSpacingCm: number | null;
  rowSpacingCm: number | null;
  borderDistanceCm?: number;
  cultivarId?: string;
  cultivarName?: string;
  cultivarVersion?: number;
};
export type PlantingAdvice = {
  firstAreaId: string;
  secondAreaId: string;
  relationship: 'companion' | 'caution' | 'unknown';
  notes: string;
  firstPlant?: PlantSnapshot;
  secondPlant?: PlantSnapshot;
};
export type PlantPoint = {
  xCm: number;
  yCm: number;
  areaIndex: number;
  rowIndex: number;
  positionId?: string;
  componentId?: string;
  plant?: PlantSnapshot;
  colorKey?: string;
  cropColorIndex?: number;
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

const referenceText = (value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 128;
function validCultivarReference(plant: PlantSnapshot): boolean {
  if (!['cultivarId', 'cultivarName', 'cultivarVersion'].some((key) => key in plant)) return true;
  return (
    typeof plant.cultivarId === 'string' &&
    plant.cultivarId.trim().length > 0 &&
    plant.cultivarId.length <= 128 &&
    typeof plant.cultivarName === 'string' &&
    plant.cultivarName.trim().length > 0 &&
    plant.cultivarName.length <= 100 &&
    Number.isSafeInteger(plant.cultivarVersion) &&
    plant.cultivarVersion! >= 1
  );
}
/** Whether a value is a complete saved crop: its names, versions and recommended
 * distances, and its cultivar and border distance when it carries them. */
export function validPlantSnapshot(value: unknown): value is PlantSnapshot {
  if (!value || typeof value !== 'object') return false;
  const plant = value as PlantSnapshot;
  return (
    [plant.id, plant.name, plant.familyId, plant.familyName].every(referenceText) &&
    [plant.typeVersion, plant.familyVersion].every((n) => Number.isSafeInteger(n) && n > 0) &&
    [plant.plantSpacingCm, plant.rowSpacingCm].every(
      (n) => n === null || (Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER),
    ) &&
    validCultivarReference(plant) &&
    (!('borderDistanceCm' in plant) || validateBorderDistanceCm(plant.borderDistanceCm!) === null)
  );
}

export const plantLabel = (plant: Pick<PlantSnapshot, 'name' | 'cultivarName'>) =>
  plant.cultivarName ? `${plant.name} · ${plant.cultivarName}` : plant.name;
export const plantSelectionKey = (plant: Pick<PlantSnapshot, 'id' | 'cultivarId'>) =>
  plant.cultivarId ? `${plant.id}:${plant.cultivarId}` : plant.id;
