/* How the care rules of a form are changed, and what the rules of a crop or a cultivar stand on. */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import type { CropDraft, EditorRow } from '@/features/catalogue/plants/utils/cropEditor';

/** What the care rules of a crop or a cultivar stand on. */
export type InheritedCare = {
  /** Every care rule of the catalogue, among which the one a row replaces is found. */
  readonly rules: readonly CareRule[];
  /** The families and the crops that wrote those rules. */
  readonly catalogue: Pick<PlantCatalogue, 'families' | 'crops'>;
  /** The draft as loaded, which tells a rule saved as left out and an inherited row that was changed. */
  readonly initialDraft: CropDraft;
};

/** The care rules of a form: whether they can be changed, and the changes its fields make to them. */
export type CareRuleEditing = {
  readonly disabled: boolean;
  /** What the rules inherit; a family's inherit nothing. */
  readonly inherited?: InheritedCare;
  /** Adds a rule of the entry's own, to be filled in. */
  readonly add: () => void;
  readonly change: (key: string, values: Partial<EditorRow>) => void;
  /** A saved rule stays, marked removed, until the save; one the form added goes. */
  readonly remove: (key: string) => void;
};
