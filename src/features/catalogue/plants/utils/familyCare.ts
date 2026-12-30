/*
 * The care rules of a family beside the ones its form was loaded with: what a save sends of them,
 * in the shape the save_family function reads. A family has nothing above it, so every rule is
 * its own. See docs/catalogues.md, "Care after planting".
 */

import { careRuleDetails } from './careRuleDraft';
import { rowStatus } from './cropEditor';
import type { CropDraftState } from './cropEditor';

/** A change to one care rule of a family: a new rule has no id, and a removed one only goes. */
export type FamilyCareChange = {
  readonly id: string | null;
  readonly version: number | null;
  readonly details: Record<string, unknown>;
  readonly remove: boolean;
};

/**
 * What a save changes of the rules of the family `familyId`, each under the key of its row, in the
 * order save_family makes and answers them: the rules taken away first.
 */
export function familyCareChanges(
  { draft, initialDraft }: CropDraftState,
  familyId: string,
): { readonly key: string; readonly change: FamilyCareChange }[] {
  const rows = [...draft.rows.filter((row) => row.removed), ...draft.rows.filter((row) => !row.removed)];
  return rows.flatMap((row) => {
    if (rowStatus(row, initialDraft) === 'unchanged' || (row.removed && !row.original)) return [];
    const change = {
      id: row.original?.id ?? null,
      version: row.original?.version ?? null,
      details: careRuleDetails(row.values, { familyId }),
      remove: row.removed,
    };
    return [{ key: row.key, change }];
  });
}
