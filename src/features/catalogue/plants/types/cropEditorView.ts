/*
 * What the crop editor's parts share: the loaded catalogue, the draft and the entry being
 * edited, whether the form can be changed right now, and the named changes its fields make.
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { CareGuidance, ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';
import type {
  CropDraftState,
  EditorRow,
  RelationshipLink,
  RelationshipTable,
} from '@/features/catalogue/plants/utils/cropEditor';

/** The catalogue as read for the editor. */
export type LoadedCrop = { readonly references: ReferenceTablesWithCrops; readonly catalogue: PlantCatalogue };

/** The entry being edited, read from the loaded catalogue and the draft. */
export type EditedCrop = LoadedCrop &
  CropDraftState & {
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
export type CropEditorView = EditedCrop & {
  readonly pending: boolean;
  /** Saving, or saved and waiting for the entry to be read again: nothing can be changed. */
  readonly locked: boolean;
};

/** The rows each section of the editor shows, worked out once from the draft. */
export type CropEditorRows = {
  readonly depths: readonly EditorRow[];
  readonly calendar: readonly EditorRow[];
  readonly companions: readonly EditorRow[];
  readonly rotations: readonly EditorRow[];
  readonly careRules: readonly EditorRow[];
};

/** The changes a field makes to the draft, each by name (cropDraftReducer). Each clears the saved message. */
export type CropEditorActions = {
  readonly changeDetail: (key: string, value: string) => void;
  readonly changeRowValue: (key: string, field: string, value: string) => void;
  readonly changeRow: (key: string, values: Partial<EditorRow>) => void;
  /** Keeps what is typed over a translation, in the details or in a row; none drops it. */
  readonly changeText: (slot: string, field: string, value: string | undefined) => void;
  readonly linkRelationship: (table: RelationshipTable, link: RelationshipLink) => void;
  readonly removeRelationship: (key: string) => void;
  /** Adds direct sowing from seed in the first calendar profile. */
  readonly addCalendarActivity: () => void;
  /** Adds a care rule of the entry's own, to be filled in. */
  readonly addCareRule: () => void;
  readonly removeRow: (key: string) => void;
  readonly changePhoto: (next?: File | null) => void;
};
