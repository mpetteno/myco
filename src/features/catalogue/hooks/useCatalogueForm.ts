/*
 * One catalogue form while it is open: the fields as edited and as last saved, and the save.
 * The save writes the entry, a new one under the id useSave keeps for it, so a press again after
 * a lost answer is the same request; then it reads the catalogue again while the form stays
 * busy. A read that fails leaves the entry saved: the form keeps what it saved, its next save
 * starts from it, and it says that the catalogue could not be read again. A refusal, a field
 * the form refuses and what the save did are kept as values and worded while rendering.
 * See docs/catalogues.md, "Using the catalogue".
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import { readCatalogueAgain } from '@/features/catalogue/api/queries';
import { savedKey, saveWords } from '@/features/catalogue/utils/saveWords';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';

export type CatalogueFormOptions<Fields, Details, Entry extends Versioned> = {
  /** Names the save among the person's saves: a new entry's id is kept under it (useSave). */
  readonly name: string;
  /** The entry the form opens on, or as a save of the screen's own left it; none for a new one. */
  readonly current: Entry | undefined;
  /** The fields as the form opens. */
  readonly initial: () => Fields;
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
  readonly readOnly: boolean;
  /** Something besides the fields is unsaved, such as a photo. */
  readonly unsaved?: boolean;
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
  /** The entry as last saved; none before a new entry's first save. */
  readonly entry: Entry | undefined;
  readonly dirty: boolean;
  /** A save runs, or the catalogue is being read again after it. */
  readonly pending: boolean;
  /** Why the last press did not save, or that the catalogue was not read again after it; or empty. */
  readonly error: string;
  /** That the last save worked and the catalogue was read again; or empty. */
  readonly message: string;
  readonly formRef: RefObject<HTMLFormElement | null>;
  /** Saves the form; true once the entry is saved, as the leave prompt asks. */
  readonly submit: (event?: FormEvent<HTMLFormElement>) => Promise<boolean>;
};

// What a press sends: the details and the entry as last saved, which a new entry has not.
type Press<Details, Entry> = { readonly details: Details; readonly saved: Entry | undefined };

// An entry the database keeps a version of.
type Versioned = { readonly version: number };

/** A catalogue form: see the top of this file. */
export function useCatalogueForm<Fields extends object, Details, Entry extends Versioned>(
  options: CatalogueFormOptions<Fields, Details, Entry>,
): CatalogueForm<Fields, Entry> {
  const { readOnly, unsaved = false, blocked = false } = options;
  const compared = options.compared ?? itself;
  const { t } = useI18n();
  const client = useQueryClient();
  const [fields, setFields] = useState(options.initial);
  const [baseline, setBaseline] = useState(fields);
  const [written, setWritten] = useState(options.current);
  const [refusal, setRefusal] = useState<DataError>();
  const [said, setSaid] = useState<TranslationKey>();
  const write = useSave({
    name: options.name,
    save: async ({ details, saved }: Press<Details, Entry>, [created]) => {
      const written = await options.save(details, saved, created);
      return { written, readAgain: await readCatalogueAgain(client) };
    },
    requestIds: ({ saved }) => (saved ? 0 : 1),
  });
  // The newer of what this form wrote and what the screen hands it, as another save of the
  // screen (a product's archive) may have written the entry since.
  const entry = newer(written, options.current);
  const dirty = !readOnly && (unsaved || JSON.stringify(compared(fields)) !== JSON.stringify(compared(baseline)));
  const formRef = useFormLeave({ dirty, pending: write.pending, submit, discard: options.onDiscard });
  function change(values: Partial<Fields>) {
    setSaid(undefined);
    setFields((previous) => ({ ...previous, ...values }));
  }
  async function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    event?.preventDefault();
    if (readOnly || blocked || write.pending) return false;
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
    const { readAgain } = outcome.result;
    const next = options.saved ? options.saved(outcome.result.written, fields) : fields;
    setWritten(outcome.result.written);
    setFields(next);
    setBaseline(next);
    setSaid(savedKey(readAgain));
    options.onSaved?.(outcome.result.written, readAgain);
    return true;
  }
  const { error, message } = saveWords(refusal ?? write.failure, said, t);
  return {
    fields,
    change,
    entry,
    dirty,
    pending: write.pending,
    error,
    message,
    formRef,
    submit,
  };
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
