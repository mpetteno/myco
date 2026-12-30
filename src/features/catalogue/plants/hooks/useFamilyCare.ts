/*
 * The care rules of a family while its form is open: read with the reference catalogue once the
 * family is saved, held as a draft of rows changed through named actions (cropDraftReducer), and
 * handed to the form's save. What the form works on is the first answer that is not being read
 * again; a save moves the draft on to what it wrote. A reader's page gets the same rules to read.
 * See docs/catalogues.md, "Care after planting".
 */

import { useReducer } from 'react';

import type { CareRule } from '@/domain/catalogue/referenceTables';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';
import type { TextEdits, TextSave } from '@/features/catalogue/localization/utils/textEdits';
import type { KeyedCareChange, WrittenFamily } from '@/features/catalogue/plants/api/familyRepository';
import { careRowKey, careRuleProblem, careRuleRows } from '@/features/catalogue/plants/utils/careRuleDraft';
import { cropDraftReducer } from '@/features/catalogue/plants/utils/cropDraftReducer';
import { draftChanged } from '@/features/catalogue/plants/utils/cropEditor';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { draftTextEdits, rowTextSaves, withoutTexts } from '@/features/catalogue/plants/utils/draftTexts';
import { familyCareChanges } from '@/features/catalogue/plants/utils/familyCare';
import { writtenDraft } from '@/features/catalogue/plants/utils/writtenCrop';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** The care rules of the family in the form, and the changes its fields make to them. */
export type FamilyCare = {
  /** The rules were read: until then the form shows none and saves none. */
  readonly ready: boolean;
  readonly rows: readonly EditorRow[];
  readonly dirty: boolean;
  readonly add: () => void;
  readonly change: (key: string, values: Partial<EditorRow>) => void;
  /** A saved rule stays, marked removed, until the save; one the form added goes. */
  readonly remove: (key: string) => void;
  /** The message for the rules that cannot be saved, when one of them cannot. */
  readonly problem: () => TranslationKey | undefined;
  /** What a save sends of the rules of the family `familyId`. */
  readonly changes: (familyId: string) => KeyedCareChange[];
  /** Moves the draft on to what a save wrote of it. */
  readonly wrote: (rows: WrittenFamily['rows']) => void;
  /** What is typed over the translations of the rules' texts. */
  readonly textEdits: TextEdits;
  /** The translations the rules ask for, at the revisions `rows` of the last save answered. */
  readonly textSaves: (rows: WrittenFamily['rows']) => TextSave[];
  /** Drops what was typed, once its translations are written. */
  readonly textsWritten: () => void;
};

/** A family's care rules to read: its own rows, and every rule of the catalogue to name them by. */
export type FamilyCareReading = { readonly rows: readonly EditorRow[]; readonly rules: readonly CareRule[] };

/** The care rules of the family `familyId`; none are read for a family not saved yet. */
export function useFamilyCare(familyId: string | undefined): FamilyCare {
  const read = useWithPlantCatalogue(referenceRead, { enabled: !!familyId });
  const [drafts, dispatch] = useReducer(cropDraftReducer, undefined);
  if (familyId && !drafts && read.data && !read.isFetching)
    dispatch({
      type: 'loaded',
      initialDraft: { details: {}, rows: careRuleRows(read.data.care_rules, { familyId }) },
    });
  return {
    ready: !!drafts,
    rows: drafts?.draft.rows ?? [],
    dirty: !!drafts && draftChanged(drafts.draft, drafts.initialDraft),
    add: () => dispatch({ type: 'addCareRule', key: careRowKey(crypto.randomUUID()) }),
    change: (key, values) => dispatch({ type: 'changeRow', key, values }),
    remove: (key) => dispatch({ type: 'removeRow', key }),
    problem: () => careRuleProblem(drafts?.draft.rows ?? []),
    changes: (id) => (drafts ? familyCareChanges(drafts, id) : []),
    wrote: (rows) => {
      if (!drafts) return;
      const written = writtenDraft(drafts, rows);
      // Texts typed over translations are not written yet: they stay as changes of the draft.
      dispatch({ type: 'rebased', state: { initialDraft: withoutTexts(written), draft: written } });
    },
    textEdits: draftTextEdits(drafts?.draft, (slot, field, value) =>
      dispatch({ type: 'changeText', slot, field, value }),
    ),
    textSaves: (rows) => (drafts ? rowTextSaves(drafts.draft, rows) : []),
    textsWritten: () => dispatch({ type: 'textsWritten' }),
  };
}

/** The care rules of the family `familyId` for its page to read; none until the reference catalogue arrives. */
export function useFamilyCareReading(familyId: string): FamilyCareReading | undefined {
  const { data } = useWithPlantCatalogue(referenceRead);
  return data && { rows: careRuleRows(data.care_rules, { familyId }), rules: data.care_rules };
}
