/*
 * The garden as one document (name, size, beds with their plans, seedbed, composters), stored
 * whole by a draft or a record, and the garden's own row beside it. Sizes and positions are cm on
 * the 5 cm grid, beds stay inside the garden and apart, and the database checks the same.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

import { MAX_ID_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { validateAreaPlan } from '@/domain/layout/areaPlanValidation';
import type { Bed } from '@/domain/layout/bed';
import { bedsOverlap, isInsideGarden } from '@/domain/layout/bed';
import { validateComposters } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import { GRID_SIZE_CM, isOnGridCm } from '@/domain/layout/garden';
import type { GardenDimensions } from '@/domain/layout/garden';
import { validDraftSeedbed, withoutStaleLinks } from '@/domain/seedbed/seedbed';
import type { DraftSeedbed } from '@/domain/seedbed/seedbed';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import type { GardenLocation } from './gardenLocation';

export type GardenDocument = {
  readonly name: string;
  readonly dimensions: GardenDimensions;
  readonly beds: readonly Bed[];
  readonly location?: GardenLocation;
  readonly seedbed?: DraftSeedbed;
  readonly composters?: readonly Composter[];
};

export type GardenSummary = {
  readonly id: string;
  readonly ownerId: string;
  readonly name: string;
  readonly dimensions: GardenDimensions;
  readonly version: number;
  readonly updatedAt: string;
  readonly location?: GardenLocation;
};

export type SavedGarden = GardenSummary & GardenDocument;

export function validateGarden(document: GardenDocument, t: Translator = english): string | null {
  if (
    document.seedbed !== undefined &&
    (!validDraftSeedbed(document.seedbed) || withoutStaleLinks(document) !== document)
  )
    return t('workspace.invalidSeedbed');
  if (!document.name.trim() || document.name.trim().length > MAX_NAME_LENGTH) return t('editor.gardenNameInvalid');
  const { widthCm, lengthCm } = document.dimensions;
  if (![widthCm, lengthCm].every((n) => isOnGridCm(n) && n >= GRID_SIZE_CM)) {
    return t('workspace.invalidDimensions');
  }
  const ids = new Set<string>();
  for (const bed of document.beds) {
    if (
      typeof bed.id !== 'string' ||
      !bed.id.trim() ||
      bed.id.length > MAX_ID_LENGTH ||
      ids.has(bed.id) ||
      typeof bed.name !== 'string' ||
      !bed.name.trim() ||
      bed.name.trim().length > MAX_NAME_LENGTH ||
      ![bed.xCm, bed.yCm, bed.widthCm, bed.lengthCm].every(isOnGridCm) ||
      bed.widthCm < GRID_SIZE_CM ||
      bed.lengthCm < GRID_SIZE_CM ||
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
