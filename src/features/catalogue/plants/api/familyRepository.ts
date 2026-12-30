/*
 * Saves a family that exists from its form in one call to save_family: its details and every
 * care rule that changed, all or nothing. The call names the loaded version of the family and of
 * each rule; a family or a rule changed elsewhere refuses the whole save. It names its request
 * too: sent again after a lost answer, the same call writes nothing and is answered as the first
 * was. A new family is saved by catalogueRepository, before it has any rule.
 * See docs/catalogues.md, "Care after planting".
 */

import { validateDetails } from '@/domain/catalogue/catalogue';
import type { FamilyDetails, PlantFamily } from '@/domain/catalogue/catalogue';
import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type { RowRevision } from '@/features/catalogue/plants/utils/cropEditor';
import type { FamilyCareChange } from '@/features/catalogue/plants/utils/familyCare';
import { invalidError } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { call } from '@/shared/supabase/database';
import { boolean, checked, integer, nullable, number, rowOf, text } from '@/shared/supabase/rows';

/** A change to a care rule, under the key of its row in the form. */
export type KeyedCareChange = { readonly key: string; readonly change: FamilyCareChange };

/** What a save wrote: the family, and each changed rule by the key of its row, none for a rule removed. */
export type WrittenFamily = {
  readonly family: PlantFamily;
  readonly rows: ReadonlyMap<string, RowRevision | null>;
};

// A family or a rule changed elsewhere since the form read it.
const saveTexts: ErrorTexts = { ...catalogueTexts, conflict: 'catalogue.saveConflict' };

/**
 * Saves `details` over the family `current` at its version, with the `changes` to its care rules;
 * the same request again answers the same.
 */
export async function saveFamilyEditor(
  details: FamilyDetails,
  current: PlantFamily,
  changes: readonly KeyedCareChange[],
  requestId: string,
): Promise<WrittenFamily> {
  const problem = invalidError(validateDetails(details));
  if (problem) throw problem;
  const answer = await call(
    'save_family',
    {
      p_family_id: current.id,
      p_expected_version: current.version,
      p_details: {
        name: details.name.trim(),
        notes: details.notes.trim(),
        plant_spacing_cm: details.plantSpacingCm,
        row_spacing_cm: details.rowSpacingCm,
        green_manure_note: details.greenManureNote ?? false,
      },
      p_changes: changes.map(({ change }) => change),
      p_request_id: requestId,
    },
    { texts: saveTexts },
  );
  const written = rowOf(answer);
  const family = rowOf(written.family);
  const rows = checked(written, 'rows', isList);
  return {
    family: {
      id: text(family, 'id'),
      name: text(family, 'name'),
      notes: text(family, 'notes'),
      plantSpacingCm: nullable(family, 'plant_spacing_cm', number),
      rowSpacingCm: nullable(family, 'row_spacing_cm', number),
      greenManureNote: boolean(family, 'green_manure_note'),
      version: integer(family, 'version'),
    },
    rows: new Map(changes.map(({ key }, index) => [key, revisionOf(rows[index])])),
  };
}

function isList(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

// The rule a change wrote; none for a rule it removed.
function revisionOf(row: unknown): RowRevision | null {
  if (row === null) return null;
  const saved = rowOf(row);
  return { id: text(saved, 'id'), version: integer(saved, 'version') };
}
