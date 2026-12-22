/*
 * The crop editor of one crop or cultivar: the reference data read with the plant catalogue the
 * Crops list shows, the draft built from the first answer and changed through named actions
 * (cropDraftReducer), the cultivar's photo, the leave prompt and the save. What the editor works
 * on is that answer until a save reads it again: a change elsewhere does not move the draft. The
 * save (save_crop, on useSave) reads the catalogue again; when that read fails the draft counts
 * as saved, so Back asks nothing, and shows what it wrote (the photo too) while the next save
 * waits for Refresh saved entry, since save_crop answers no versions. An entry no longer in the data is missing, which no retry changes. The
 * heading takes the focus once, when the editor is ready.
 */

import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import { validSeedbedGrowingDays, validSeedbedSurvival } from '@/domain/catalogue/cropGuidance';
import type { ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceModel';
import { fetchWithPlants, readCatalogueAgain, referenceRead, reloadCatalogue } from '@/features/catalogue/api/queries';
import { useCatalogueAdmin } from '@/features/catalogue/hooks/useCatalogueAdmin';
import { useWithPlants } from '@/features/catalogue/hooks/useWithPlants';
import { stageCataloguePhoto } from '@/features/catalogue/photos/api/cataloguePhotoRepository';
import { saveCropEditor } from '@/features/catalogue/plants/api/cropEditorRepository';
import type { CropEdit, CropEntry } from '@/features/catalogue/plants/api/cropEditorRepository';
import type {
  CropEditorActions,
  CropEditorRows,
  CropEditorView,
  LoadedCrop,
} from '@/features/catalogue/plants/types/cropEditorScope';
import { createCropDraft } from '@/features/catalogue/plants/utils/cropDraft';
import { cropDraftReducer } from '@/features/catalogue/plants/utils/cropDraftReducer';
import type { CropDraftAction } from '@/features/catalogue/plants/utils/cropDraftReducer';
import { draftChanged } from '@/features/catalogue/plants/utils/cropEditor';
import type { CropDraft, EditorTable } from '@/features/catalogue/plants/utils/cropEditor';
import { editorScope } from '@/features/catalogue/plants/utils/editorScope';
import { saveWords } from '@/features/catalogue/utils/saveWords';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';

/** The entry to edit, a crop or one of its cultivars, and what its host does once it shows. */
export type CropEditorTarget = {
  readonly cropId: string;
  readonly cultivarId?: string;
  /** Called once the editor shows its entry, after its heading took the focus. */
  readonly onReady?: () => void;
};

/** Reading, gone from the catalogue, its read failed, or shown. */
export type CropEditorStatus = 'loading' | 'missing' | 'failed' | 'ready';

/** The save and what it says. */
export type CropEditorSave = {
  readonly pending: boolean;
  /** Saved, but the catalogue could not be read again: nothing saves until `refresh` reads it. */
  readonly unread: boolean;
  readonly error: string;
  readonly message: string;
  /** Reads the saved entry again. */
  readonly refresh: () => void;
};

export type CropEditor = {
  readonly status: CropEditorStatus;
  /** Why the read failed, when it did. */
  readonly error: string;
  readonly retry: () => void;
  /** The entry and its draft, once shown. */
  readonly view?: CropEditorView;
  readonly rows: CropEditorRows;
  readonly actions: CropEditorActions;
  readonly dirty: boolean;
  readonly photo: PhotoDraft;
  readonly save: CropEditorSave;
  readonly formRef: RefObject<HTMLFormElement | null>;
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
  readonly submit: (event?: FormEvent<HTMLFormElement>) => Promise<boolean>;
  readonly discard: () => void;
};

// What one press sends: the entry at its loaded versions, and the draft beside the one loaded.
type Press = { readonly entry: CropEntry; readonly edit: CropEdit };

// What a save wrote that the editor has not read back: the cultivar's photo path, when it changed.
type Written = { readonly photoPath?: string | null };

const noRows: CropEditorRows = { depths: [], calendar: [], companions: [], rotations: [] };

/** The crop editor of `target`: see the top of this file. */
export function useCropEditor({ cropId, cultivarId, onReady }: CropEditorTarget): CropEditor {
  const { t } = useI18n();
  const client = useQueryClient();
  const reference = useWithPlants(referenceRead);
  const admin = useCatalogueAdmin();
  const photo = usePhotoDraft();
  const [loaded, setLoaded] = useState<LoadedCrop>();
  const [drafts, dispatch] = useReducer(cropDraftReducer, undefined);
  const [missing, setMissing] = useState(false);
  const [written, setWritten] = useState<Written>();
  const [said, setSaid] = useState<TranslationKey>();
  const [refusal, setRefusal] = useState<TranslationKey>();
  const headingRef = useRef<HTMLHeadingElement>(null);
  function adopt(data: ReferenceTablesWithCrops) {
    const initial = createCropDraft(data, data.plantCatalogue, cropId, cultivarId);
    if (!initial) return setMissing(true);
    setLoaded({ data, catalogue: data.plantCatalogue });
    dispatch({ type: 'loaded', initial });
  }
  // What the editor works on is the first answer that is not being read again, once the flag is
  // known: a copy the store holds out of date is not edited.
  if (!loaded && !missing && !reference.isFetching && reference.data && admin.known) adopt(reference.data);
  const write = useSave({
    name: 'crop',
    save: async ({ entry, edit }: Press) => {
      const photoPath = entry.cultivarId ? await photo.resolve(stageCataloguePhoto) : undefined;
      await saveCropEditor(entry, edit, photoPath);
      return { data: await readSaved(client), photoPath };
    },
  });
  const reading = useSave({
    name: 'crop reading',
    save: () => reloadCatalogue(client).then(() => fetchWithPlants(client, referenceRead)),
  });
  const pending = write.pending || reading.pending;
  const scope = editorScope(loaded, drafts, { cropId, cultivarId, admin: admin.value });
  const unread = written !== undefined;
  const view = scope && { ...scope, owner: writtenOwner(scope.owner, written), pending, locked: pending || unread };
  const dirty = !missing && !!drafts && (draftChanged(drafts.draft, drafts.initial) || photo.dirty);
  function change(action: CropDraftAction) {
    setSaid(undefined);
    dispatch(action);
  }
  function saved(data: ReferenceTablesWithCrops | undefined, photoPath?: string | null) {
    photo.change();
    if (data) adopt(data);
    else dispatch({ type: 'saved' });
    setWritten(data ? undefined : { photoPath });
    setSaid(data ? 'catalogue.savedAll' : 'translation.savedEntryNotReadAgain');
  }
  async function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    event?.preventDefault();
    if (!view?.admin || !dirty || unread || photo.blocked || pending) return false;
    const invalid = invalidCare(view);
    setRefusal(invalid);
    setSaid(undefined);
    if (invalid) {
      write.clear();
      return false;
    }
    const { owner, crop, draft, initial } = view;
    const outcome = await write.run({
      entry: { cropId, cultivarId, version: owner.version, cropVersion: crop.version },
      edit: { draft, initial },
    });
    if (outcome.status === 'saved') saved(outcome.result.data, outcome.result.photoPath);
    return outcome.status === 'saved';
  }
  async function refresh() {
    const outcome = await reading.run({ cropId, cultivarId });
    if (outcome.status === 'saved') saved(outcome.result);
  }
  function discard() {
    photo.change();
    dispatch({ type: 'reset' });
    setSaid(undefined);
    setRefusal(undefined);
    write.clear();
  }
  const blocker = saveBlocker(unread, photo.blocked);
  const formRef = useFormLeave({ dirty, pending, submit, saveUnavailable: blocker && t(blocker), discard });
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
  const readError = !loaded && reference.error && !reference.isFetching ? errorText(reference.error, t) : '';
  return {
    status: statusOf(missing, ready, readError),
    error: readError,
    retry: () => void reference.refetch(),
    view,
    rows: drafts ? rowsOf(drafts.draft) : noRows,
    actions: {
      changeDetail: (key, value) => change({ type: 'changeDetail', key, value }),
      changeRowValue: (key, field, value) => change({ type: 'changeRowValue', key, field, value }),
      changeRow: (key, values) => change({ type: 'changeRow', key, values }),
      linkRelationship: (table, { target, relationship }) =>
        change({ type: 'linkRelationship', table, target, relationship, key: crypto.randomUUID() }),
      removeRelationship: (key) => change({ type: 'removeRelationship', key }),
      addCalendarActivity: () =>
        change({
          type: 'addCalendarActivity',
          key: crypto.randomUUID(),
          profileId: loaded?.data.calendar_profiles[0]?.id ?? '',
        }),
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
      refresh: () => void refresh(),
    },
    formRef,
    headingRef,
    submit,
    discard,
  };
}

// The entry with the photo a save wrote, shown until the entry is read again.
function writtenOwner(owner: ReferenceRow, written: Written | undefined): ReferenceRow {
  return written?.photoPath === undefined ? owner : { ...owner, photo_path: written.photoPath };
}

// The reference data once the catalogue was read again after a save; none when a read failed.
async function readSaved(client: QueryClient): Promise<ReferenceTablesWithCrops | undefined> {
  if (!(await readCatalogueAgain(client))) return undefined;
  return fetchWithPlants(client, referenceRead).catch(() => undefined);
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
  if (unread) return 'translation.savedEntryNotReadAgain';
  return photoBlocked ? 'translation.photoBlocksSave' : undefined;
}
