/*
 * The crop editor of one crop or cultivar: the reference data read with the plant catalogue the
 * Crops list shows, the draft built from the first answer and changed through named actions
 * (cropDraftReducer), the cultivar's photo, the leave prompt and the save. What the editor works
 * on is that answer until a save reads it again: a change elsewhere does not move the draft. The
 * save (useCropSave) reads the catalogue again; when that read fails the draft counts as saved,
 * so Back asks nothing, and shows what it wrote (the photo too) while the next save waits for
 * Refresh saved entry. A press whose answer was lost and that turns out written moves the draft on
 * to what it wrote; Discard after a lost answer reads the entry again, since nothing here tells what
 * was written, and waits for Refresh saved entry too when that read fails. An entry no longer in the data is missing, which no retry changes. The heading
 * takes the focus once, when the editor is ready.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import { validSeedbedGrowingDays, validSeedbedSurvival } from '@/domain/catalogue/cropGuidance';
import type { ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';
import { fetchWithPlantCatalogue, referenceRead, reloadCatalogue } from '@/features/catalogue/api/queries';
import { useCatalogueAdmin } from '@/features/catalogue/hooks/useCatalogueAdmin';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';
import type { CropEntry } from '@/features/catalogue/plants/api/cropEditorRepository';
import { useCropSave } from '@/features/catalogue/plants/hooks/useCropSave';
import type {
  CropEditorActions,
  CropEditorRows,
  CropEditorView,
  LoadedCrop,
} from '@/features/catalogue/plants/types/cropEditorView';
import { careRowKey, careRuleProblem } from '@/features/catalogue/plants/utils/careRuleDraft';
import { createCropDraft } from '@/features/catalogue/plants/utils/cropDraft';
import { cropDraftReducer } from '@/features/catalogue/plants/utils/cropDraftReducer';
import type { CropDraftAction } from '@/features/catalogue/plants/utils/cropDraftReducer';
import { draftChanged } from '@/features/catalogue/plants/utils/cropEditor';
import type { CropDraft, EditorTable } from '@/features/catalogue/plants/utils/cropEditor';
import { editedCrop } from '@/features/catalogue/plants/utils/editedCrop';
import { saveWords } from '@/features/catalogue/utils/saveWords';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';
import { useFieldCheck } from '@/shared/ui/useFieldCheck';
import type { FieldCheck } from '@/shared/ui/useFieldCheck';

/** The entry to edit, a crop or one of its cultivars, and what its host does once it shows. */
export type CropEditorTarget = {
  readonly cropId: string;
  readonly cultivarId?: string;
  /** Called once the editor shows its entry, after its heading took the focus. */
  readonly onReady?: () => void;
};

const cropEditorStatuses = ['loading', 'missing', 'failed', 'ready'] as const;

/** Reading, gone from the catalogue, its read failed, or shown. */
export type CropEditorStatus = (typeof cropEditorStatuses)[number];

/** The save and what it says. */
export type CropEditorSave = {
  readonly pending: boolean;
  /** Saved, but the catalogue could not be read again: nothing saves until `refresh` reads it. */
  readonly unread: boolean;
  readonly error: string;
  readonly message: string;
  /** Reads the saved entry again. */
  readonly reload: () => void;
};

export type CropEditorState = {
  readonly status: CropEditorStatus;
  /** Why the read failed, when it did. */
  readonly error: string;
  readonly reload: () => void;
  /** The entry and its draft, once shown. */
  readonly view?: CropEditorView;
  readonly rows: CropEditorRows;
  readonly actions: CropEditorActions;
  readonly dirty: boolean;
  readonly photo: PhotoDraft;
  readonly save: CropEditorSave;
  readonly formRef: RefObject<HTMLFormElement | null>;
  /** What the fields say is wrong with them, for the `CheckedForm`. */
  readonly check: FieldCheck;
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
  readonly submit: (event?: FormEvent<HTMLFormElement>) => Promise<boolean>;
  readonly discard: () => void;
};

// What a save wrote that the editor has not read back: the cultivar's photo path, when it changed.
type Written = { readonly photoPath?: string | null };

const noRows: CropEditorRows = { depths: [], calendar: [], companions: [], rotations: [], careRules: [] };

/** The crop editor of `target`: see the top of this file. */
export function useCropEditor({ cropId, cultivarId, onReady }: CropEditorTarget): CropEditorState {
  const { t } = useI18n();
  const client = useQueryClient();
  const referenceLoad = useWithPlantCatalogue(referenceRead);
  const admin = useCatalogueAdmin();
  const photo = usePhotoDraft();
  const [loaded, setLoaded] = useState<LoadedCrop>();
  const [drafts, dispatch] = useReducer(cropDraftReducer, undefined);
  const [missing, setMissing] = useState(false);
  const [written, setWritten] = useState<Written>();
  // The entry at the versions a press whose answer was lost wrote, until the catalogue is read again.
  const [standing, setStanding] = useState<CropEntry>();
  const [said, setSaid] = useState<TranslationKey>();
  const [refusal, setRefusal] = useState<TranslationKey>();
  const headingRef = useRef<HTMLHeadingElement>(null);
  function adopt(references: ReferenceTablesWithCrops) {
    const initialDraft = createCropDraft(references, references.plantCatalogue, cropId, cultivarId);
    if (!initialDraft) return setMissing(true);
    setLoaded({ references, catalogue: references.plantCatalogue });
    setStanding(undefined);
    dispatch({ type: 'loaded', initialDraft });
  }
  // What the editor works on is the first answer that is not being read again, once the flag is
  // known: a copy the store holds out of date is not edited.
  if (!loaded && !missing && !referenceLoad.isFetching && referenceLoad.data && admin.known) adopt(referenceLoad.data);
  const write = useCropSave(photo, ({ entry, edit }) => {
    setStanding(entry);
    dispatch({ type: 'rebased', state: edit });
  });
  const reading = useSave({
    name: 'crop reading',
    save: () => reloadCatalogue(client).then(() => fetchWithPlantCatalogue(client, referenceRead)),
  });
  const pending = write.pending || reading.pending;
  const edited = editedCrop(loaded, drafts, { cropId, cultivarId, admin: admin.value });
  const unread = written !== undefined;
  const view = edited && { ...edited, owner: writtenOwner(edited.owner, written), pending, locked: pending || unread };
  const dirty = !missing && !!drafts && (draftChanged(drafts.draft, drafts.initialDraft) || photo.dirty);
  function change(action: CropDraftAction) {
    setSaid(undefined);
    dispatch(action);
  }
  function saved(references: ReferenceTablesWithCrops | undefined, photoPath?: string | null) {
    photo.change();
    if (references) adopt(references);
    else dispatch({ type: 'saved' });
    setWritten(references ? undefined : { photoPath });
    setSaid(references ? 'catalogue.savedAll' : 'catalogue.savedEntryNotReadAgain');
  }
  // Texts not written stay typed on the saved entry, for the next press of Save.
  function keepTexts(from: CropDraft) {
    dispatch({ type: 'retype', from });
    setSaid(undefined);
    setRefusal('translation.notSaved');
  }
  async function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    event?.preventDefault();
    if (!view?.admin || !dirty || unread || photo.blocked || pending) return false;
    const filled = check.passes();
    const invalid = filled ? (invalidCare(view) ?? careRuleProblem(view.draft.rows)) : undefined;
    setRefusal(invalid);
    setSaid(undefined);
    if (!filled || invalid) {
      write.clear();
      return false;
    }
    const { owner, crop, draft, initialDraft } = view;
    const outcome = await write.run({
      entry: standing ?? { cropId, cultivarId, entryVersion: owner.version, cropVersion: crop.version },
      edit: { draft, initialDraft },
    });
    if (outcome.status !== 'saved') return false;
    const { references, photoPath, textsSaved } = outcome.result;
    saved(references, photoPath);
    if (!textsSaved) keepTexts(draft);
    return textsSaved;
  }
  async function refresh() {
    const outcome = await reading.run({ cropId, cultivarId });
    if (outcome.status === 'saved') saved(outcome.result);
  }
  // The entry as it is in the database, after changes discarded that may have been written.
  async function readDiscarded() {
    setWritten({ photoPath: undefined });
    const outcome = await reading.run({ cropId, cultivarId });
    if (outcome.status !== 'saved') return;
    adopt(outcome.result);
    setWritten(undefined);
  }
  function discard() {
    photo.change();
    dispatch({ type: 'reset' });
    setSaid(undefined);
    setRefusal(undefined);
    write.clear();
    if (write.forget() || standing) void readDiscarded();
  }
  const blocker = saveBlocker(unread, photo.blocked);
  const formRef = useFormLeave({ dirty, pending, submit, saveUnavailable: blocker && t(blocker), discard });
  const check = useFieldCheck(formRef);
  const ready = view !== undefined;
  // The screen around the editor is told once, when the editor first shows.
  const announceReady = useEffectEvent(() => onReady?.());
  useEffect(() => {
    if (!ready) return;
    headingRef.current?.focus({ preventScroll: true });
    announceReady();
  }, [ready]);
  // A Refresh saved entry that fails says so before the words of the save, which still hold.
  const words = saveWords(write.failure, said, t);
  const readAgainFailed = reading.failure ? errorText(reading.failure, t) : '';
  const readError =
    !loaded && referenceLoad.error && !referenceLoad.isFetching ? errorText(referenceLoad.error, t) : '';
  return {
    status: statusOf(missing, ready, readError),
    error: readError,
    reload: () => void referenceLoad.refetch(),
    view,
    rows: drafts ? rowsOf(drafts.draft) : noRows,
    actions: {
      changeDetail: (key, value) => change({ type: 'changeDetail', key, value }),
      changeRowValue: (key, field, value) => change({ type: 'changeRowValue', key, field, value }),
      changeRow: (key, values) => change({ type: 'changeRow', key, values }),
      changeText: (slot, field, value) => change({ type: 'changeText', slot, field, value }),
      linkRelationship: (table, { target, relationship }) =>
        change({ type: 'linkRelationship', table, target, relationship, key: crypto.randomUUID() }),
      removeRelationship: (key) => change({ type: 'removeRelationship', key }),
      addCalendarActivity: () =>
        change({
          type: 'addCalendarActivity',
          key: crypto.randomUUID(),
          profileId: loaded?.references.calendar_profiles[0]?.id ?? '',
        }),
      addCareRule: () => change({ type: 'addCareRule', key: careRowKey(crypto.randomUUID()) }),
      removeRow: (key) => change({ type: 'removeRow', key }),
      changePhoto: (next) => {
        setSaid(undefined);
        photo.change(next);
      },
    },
    dirty,
    photo,
    save: {
      pending,
      unread,
      error: refusal ? t(refusal) : [readAgainFailed, words.error].filter(Boolean).join(' '),
      message: words.message,
      reload: () => void refresh(),
    },
    formRef,
    check,
    headingRef,
    submit,
    discard,
  };
}

// The entry with the photo a save wrote, shown until the entry is read again.
function writtenOwner(owner: ReferenceRow, written: Written | undefined): ReferenceRow {
  return written?.photoPath === undefined ? owner : { ...owner, photo_path: written.photoPath };
}

function statusOf(missing: boolean, ready: boolean, readError: string): CropEditorStatus {
  if (missing) return 'missing';
  if (ready) return 'ready';
  return readError ? 'failed' : 'loading';
}

function rowsOf(draft: CropDraft): CropEditorRows {
  const of = (table: EditorTable) => draft.rows.filter((row) => row.table === table);
  return {
    depths: of('plant_depths'),
    calendar: of('plant_calendar_entries'),
    companions: of('companion_rules'),
    rotations: of('rotation_rules'),
    careRules: of('care_rules'),
  };
}

// The message for care guidance that cannot be saved, checked in the order the form shows it.
function invalidCare({ care }: CropEditorView): TranslationKey | undefined {
  if (!validSeedbedGrowingDays(care.values)) return 'planning.seedbedGrowingDaysInvalid';
  if (!validSeedbedSurvival(care.values)) return 'planning.seedbedSurvivalInvalid';
  return undefined;
}

// Why the editor cannot save now, for the leave prompt: a save whose entry was not read again,
// or a photo that is invalid or still in the camera.
function saveBlocker(unread: boolean, photoBlocked: boolean): TranslationKey | undefined {
  if (unread) return 'catalogue.savedEntryNotReadAgain';
  return photoBlocked ? 'catalogue.photoBlocksSave' : undefined;
}
