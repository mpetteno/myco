/* What every list of a crop's companion or rotation relationships shares while it is edited. */

import type { CropDraft, RelationshipTable } from '@/features/catalogue/plants/utils/cropEditor';

/** One relationship row of the crop being edited. */
export type RelationshipRow = CropDraft['rows'][number];

/** One list of relationships: its value and heading. */
export type RelationshipGroupKind = { readonly value: string; readonly label: string };

/** The relationship table being edited and the actions on it, shared by its lists and rows. */
export type RelationshipListContext = {
  readonly table: RelationshipTable;
  readonly initialDraft: CropDraft;
  readonly linkChoices: readonly { value: string; label: string; familyId?: string }[];
  readonly rotationFamilyId?: string;
  readonly editable: boolean;
  readonly pending: boolean;
  /** The label of a linked plant, or the unknown-plant text. */
  readonly name: (target: string) => string;
  readonly onLink: (target: string, relationship: string) => void;
  readonly onRemove: (key: string) => void;
};
