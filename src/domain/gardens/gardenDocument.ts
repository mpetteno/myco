import { validateAreaPlan } from '@/domain/layout/areaPlanValidation';
import type { Bed } from '@/domain/layout/bed';
import { bedsOverlap, isInsideGarden } from '@/domain/layout/bed';
import { validateComposters } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import type { GardenDimensions } from '@/domain/layout/garden';
import { validDraftSeedbed } from '@/domain/seedbed/seedbed';
import type { DraftSeedbed } from '@/domain/seedbed/seedbed';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import type { GardenLocation } from './gardenLocation';

export type GardenDocument = {
  name: string;
  dimensions: GardenDimensions;
  beds: Bed[];
  location?: GardenLocation;
  seedbed?: DraftSeedbed;
  composters?: Composter[];
};
export type GardenSummary = {
  id: string;
  ownerId: string;
  name: string;
  dimensions: GardenDimensions;
  version: number;
  updatedAt: string;
  location?: GardenLocation;
};
export type SavedGarden = GardenSummary & GardenDocument;

export function validateGarden(document: GardenDocument, t: Translator = english): string | null {
  if (document.seedbed !== undefined && !validDraftSeedbed(document.seedbed)) return t('workspace.invalidSeedbed');
  if (!document.name.trim() || document.name.trim().length > 100) return t('editor.gardenNameInvalid');
  const { widthCm, lengthCm } = document.dimensions;
  if (![widthCm, lengthCm].every((n) => Number.isSafeInteger(n) && n >= 5 && n % 5 === 0)) {
    return t('workspace.invalidDimensions');
  }
  const ids = new Set<string>();
  for (const bed of document.beds) {
    if (
      typeof bed.id !== 'string' ||
      !bed.id.trim() ||
      ids.has(bed.id) ||
      typeof bed.name !== 'string' ||
      !bed.name.trim() ||
      ![bed.xCm, bed.yCm, bed.widthCm, bed.lengthCm].every((n) => Number.isSafeInteger(n) && n % 5 === 0) ||
      bed.widthCm < 5 ||
      bed.lengthCm < 5 ||
      !isInsideGarden(bed, document.dimensions)
    ) {
      return t('workspace.invalidBed');
    }
    if (document.beds.some((other) => ids.has(other.id) && bedsOverlap(bed, other)))
      return t('workspace.overlappingBeds');
    if (bed.areaPlan !== undefined) {
      const invalid = validateAreaPlan(bed.areaPlan, bed, t);
      if (invalid) return invalid;
    }
    ids.add(bed.id);
  }
  return validateComposters(document.composters, document.beds, t);
}
