/*
 * What the crop editor's parts share: the loaded catalogue, the draft and the entry being
 * edited, plus whether the form can be changed right now.
 */

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { CareGuidance, ReferenceData, ReferenceRow } from '@/domain/catalogue/referenceModel';
import type { CropDraft, EditorRow } from '@/features/catalogue/plants/utils/cropEditor';

/** The catalogue as loaded for the editor, with the draft it gave. */
export type LoadedCrop = { readonly data: ReferenceData; readonly catalogue: Catalogue; readonly initial: CropDraft };

/** The entry being edited, read from the loaded catalogue and the current draft. */
export type CropEditorScope = LoadedCrop & {
  readonly draft: CropDraft;
  readonly cropId: string;
  readonly cultivarId?: string;
  readonly crop: ReferenceRow;
  /** The crop, or the cultivar when one is edited. */
  readonly owner: ReferenceRow;
  readonly family?: ReferenceRow;
  /** The crop's own care guidance, which a cultivar inherits. */
  readonly baseCare?: CareGuidance;
  /** The draft's care guidance row. */
  readonly care: EditorRow;
  readonly admin: boolean;
};

/** The scope with the save state the fields need. */
export type CropEditorView = CropEditorScope & {
  readonly pending: boolean;
  /** Saving, or saved and waiting for a refresh: nothing can be changed. */
  readonly locked: boolean;
};

/** The changes a field can make to the draft. Each clears the saved message. */
export type CropDraftEdits = {
  readonly changeDetails: (key: string, value: string) => void;
  readonly changeRow: (key: string, values: Partial<EditorRow>) => void;
  readonly valueChanged: (row: EditorRow, key: string, value: string) => void;
  readonly addCalendarActivity: (profileId: string) => void;
  readonly remove: (row: EditorRow) => void;
  readonly replace: (draft: CropDraft) => void;
  readonly clearMessage: () => void;
};
