/*
 * One catalogue form while it is open: the fields as edited and as last saved, and the save.
 * The save writes the entry, a new one under an id this form keeps until it saves (useSave), so
 * a press again after a lost answer, with the fields changed or not, writes over what the first
 * press wrote instead of adding a second entry; then it reads the catalogue again while the form
 * stays busy. A read that fails leaves the entry saved: the form keeps what it saved, and so does
 * the person's store until the catalogue is read, so the next save starts from it here or in a
 * form opened on the entry again; and it says that the catalogue could not be read again. A
 * refusal, a field the form refuses and what the save did are kept as values and worded while
 * rendering. What is typed over a translation is written as translations once the entry is saved
 * (textEdits.ts). See docs/catalogues.md, "Using the catalogue".
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import type { CatalogueEntity } from '@/domain/catalogue/catalogueTranslation';
import { keepWritten, readCatalogueAgain, writtenEntry } from '@/features/catalogue/api/queries';
import { useTypedTexts } from '@/features/catalogue/localization/hooks/useTypedTexts';
import { saveTexts } from '@/features/catalogue/localization/utils/saveTexts';
import type { RowTexts, TextEdits, TextSave } from '@/features/catalogue/localization/utils/textEdits';
import { savedKey, saveWords } from '@/features/catalogue/utils/saveWords';
import { dataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { sameData } from '@/shared/types/sameData';
import { useFieldCheck } from '@/shared/ui/useFieldCheck';
import type { FieldCheck } from '@/shared/ui/useFieldCheck';

export type CatalogueFormOptions<Fields, Details, Entry extends Versioned> = {
  /** Names the save among the person's saves, and the entries kept of it (writtenEntry). */
  readonly name: string;
  /** The entry the form opens on, or as a save of the screen's own left it; none for a new one. */
  readonly current: Entry | undefined;
  /** The fields as the form opens on `entry`, the newest it knows of `current`. */
  readonly initial: (entry: Entry | undefined) => Fields;
  /** What tells whether the fields changed; the fields themselves unless given. */
  readonly compared?: (fields: Fields) => unknown;
  /** What a save sends, from the fields and the form's elements. */
  readonly details: (fields: Fields, form: HTMLFormElement | null) => Details;
  /** Why the details cannot be saved, worded where it is shown; null when they can. */
  readonly check?: (details: Details) => DataError | null;
  /** Saves the details: `current` at its version, or a new entry under the id `created`. */
  readonly save: (details: Details, current: Entry | undefined, created: string | undefined) => Promise<Entry>;
  /** The fields once `entry` was saved from them; the fields as they are unless given. */
  readonly saved?: (entry: Entry, fields: Fields) => Fields;
  /** Something besides the fields is unsaved, such as a photo. */
  readonly unsaved?: boolean;
  /** The table of the entry, when its fields can show and edit a translation. */
  readonly textEntity?: CatalogueEntity;
  /** The translations other rows of the form ask for, after a save; `done` drops what they held. */
  readonly otherTexts?: { readonly saves: () => readonly TextSave[]; readonly done: () => void };
  /** Something besides the fields stops a save for now, such as a photo being prepared. */
  readonly blocked?: boolean;
  /** Called with the field the form refused focused, after a press of Save. */
  readonly onRefused?: (form: HTMLFormElement | null) => void;
  /** Leaves the form without saving, from the leave prompt. */
  readonly onDiscard: () => void;
  /** Called with the entry as saved, and whether the catalogue was read again after it. */
  readonly onSaved?: (entry: Entry, readAgain: boolean) => void;
};

export type CatalogueForm<Fields, Entry> = {
  readonly fields: Fields;
  /** Changes some fields and drops what the last save said. */
  readonly change: (values: Partial<Fields>) => void;
  /** What is typed over the translations of the entry's own fields. */
  readonly textEdits: TextEdits;
  /** The entry as last saved, or the newest version of it the form knows; none before a new entry's first save. */
  readonly entry: Entry | undefined;
  readonly dirty: boolean;
  /** A save runs, or the catalogue is being read again after it. */
  readonly pending: boolean;
  /** Why the last press did not save, or that the catalogue was not read again after it; or empty. */
  readonly error: string;
  /** That the last save worked and the catalogue was read again; or empty. */
  readonly message: string;
  readonly formRef: RefObject<HTMLFormElement | null>;
  /** What the fields say is wrong with them, for the `CheckedForm`. */
  readonly check: FieldCheck;
  /** Saves the form; true once the entry is saved, as the leave prompt asks. */
  readonly submit: (event?: FormEvent<HTMLFormElement>) => Promise<boolean>;
  /** Drops what the last press said, its failure or its words, as another save of the form does. */
  readonly clear: () => void;
  /** Keeps an entry another save of the form wrote, such as a product's archive, for the next save to start from. */
  readonly wrote: (entry: Entry, readAgain: boolean) => void;
};

// What a press sends: the details and the entry as last saved, which a new entry has not.
type Press<Details, Entry> = { readonly details: Details; readonly saved: Entry | undefined };

// An entry the database keeps a version of.
type Versioned = { readonly id: string; readonly version: number };

/** A catalogue form: see the top of this file. */
export function useCatalogueForm<Fields extends object, Details, Entry extends Versioned>(
  options: CatalogueFormOptions<Fields, Details, Entry>,
): CatalogueForm<Fields, Entry> {
  const { unsaved = false, blocked = false } = options;
  const compared = options.compared ?? itself;
  const { t, locale } = useI18n();
  const client = useQueryClient();
  // What the form opened on: the entry, as a form wrote it while the catalogue could not be read
  // again when that is newer than the lists that hand it over, and this form's request, under
  // which a new entry keeps its id across the form's presses until it saves.
  const [opened] = useState(() => {
    const id = options.current?.id;
    const kept = id === undefined ? undefined : writtenEntry<Entry>(client, options.name, id);
    return { entry: newer(kept, options.current), request: crypto.randomUUID() };
  });
  const [fields, setFields] = useState(() => options.initial(opened.entry));
  const [baseline, setBaseline] = useState(fields);
  const [written, setWritten] = useState(opened.entry);
  const [refusal, setRefusal] = useState<DataError>();
  const [said, setSaid] = useState<TranslationKey>();
  const { texts, textEdits, textsWritten } = useTypedTexts(() => setSaid(undefined));
  const write = useSave({
    name: options.name,
    save: async ({ details, saved }: Press<Details, Entry>, [created]) => {
      const written = await options.save(details, saved, created);
      const asked = entryTexts(options.textEntity, written, texts);
      const textsSaved = await saveTexts(client, locale, [...asked, ...(options.otherTexts?.saves() ?? [])]);
      return { written, textsSaved, readAgain: await readCatalogueAgain(client) };
    },
    requestIds: ({ saved }) => (saved ? 0 : 1),
    key: () => opened.request,
  });
  // The newer of what this form wrote and what the screen hands it, as another save of the
  // screen (a product's archive) may have written the entry since.
  const entry = newer(written, options.current);
  const dirty = unsaved || !!texts || !sameData(compared(fields), compared(baseline));
  const formRef = useFormLeave({ dirty, pending: write.pending, submit, discard: options.onDiscard });
  const check = useFieldCheck(formRef);
  function change(values: Partial<Fields>) {
    setSaid(undefined);
    setFields((previous) => ({ ...previous, ...values }));
  }
  async function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    event?.preventDefault();
    if (blocked || write.pending) return false;
    if (!check.passes()) {
      clear();
      return false;
    }
    const details = options.details(fields, formRef.current);
    const problem = options.check?.(details) ?? null;
    setRefusal(problem ?? undefined);
    setSaid(undefined);
    if (problem) {
      write.clear();
      options.onRefused?.(formRef.current);
      return false;
    }
    const outcome = await write.run({ details, saved: entry });
    if (outcome.status !== 'saved') return false;
    const { readAgain, textsSaved } = outcome.result;
    const next = options.saved ? options.saved(outcome.result.written, fields) : fields;
    wrote(outcome.result.written, readAgain);
    setFields(next);
    setBaseline(next);
    // Texts not written stay typed, for the next press: the form is not left as saved.
    if (!textsSaved) {
      setRefusal(dataError('translation.notSaved'));
      return false;
    }
    textsWritten();
    options.otherTexts?.done();
    setSaid(savedKey(readAgain));
    options.onSaved?.(outcome.result.written, readAgain);
    return true;
  }
  function clear() {
    setRefusal(undefined);
    setSaid(undefined);
    write.clear();
  }
  function wrote(entry: Entry, readAgain: boolean) {
    setWritten(entry);
    if (!readAgain) keepWritten(client, options.name, entry);
  }
  const { error, message } = saveWords(refusal ?? write.failure, said, t);
  return {
    fields,
    change,
    textEdits,
    entry,
    dirty,
    pending: write.pending,
    error,
    message,
    formRef,
    check,
    submit,
    clear,
    wrote,
  };
}

// The translations the entry's own fields ask for, after its save.
function entryTexts(entity: CatalogueEntity | undefined, written: Versioned, edits: RowTexts | undefined): TextSave[] {
  return entity && edits ? [{ entity, written, saved: written, edits }] : [];
}

// The entry of the higher version, of two that may each be missing.
function newer<Entry extends Versioned>(one: Entry | undefined, other: Entry | undefined): Entry | undefined {
  if (!one || !other) return one ?? other;
  return other.version > one.version ? other : one;
}

// The fields compared as they are.
function itself(fields: unknown): unknown {
  return fields;
}
