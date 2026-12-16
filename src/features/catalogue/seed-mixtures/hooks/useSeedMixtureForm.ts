/*
 * The seed mixture form while it is open: the name, notes and components as edited, and the
 * save. A save that reached the database but whose reload failed keeps the form locked until
 * the reload succeeds. See docs/catalogues.md, "Seed mixtures".
 */

import { useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import { validateSeedMixture } from '@/domain/catalogue/seedMixture';
import type { SeedMixture, SeedMixtureComponent, SeedMixtureDetails } from '@/domain/catalogue/seedMixture';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { GardenStorageError, storageErrorText } from '@/shared/errors/gardenErrors';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';

export type SeedMixtureFormOptions = {
  readonly catalogue: Catalogue;
  readonly current: SeedMixture | undefined;
  readonly readOnly: boolean;
  /** Saves the mixture and gives back the reload that shows it saved. */
  readonly onSave: (details: SeedMixtureDetails) => Promise<() => Promise<void>>;
  readonly onCancel: () => void;
};

export type SeedMixtureForm = {
  readonly draft: SeedMixtureDetails;
  readonly change: (values: Partial<SeedMixtureDetails>) => void;
  /** Changes the component at `index`. */
  readonly update: (index: number, values: Partial<SeedMixtureComponent>) => void;
  readonly pending: boolean;
  readonly error: string;
  readonly message: string;
  /** The mixture was saved but not reloaded; only the reload can run. */
  readonly reloadNeeded: boolean;
  readonly form: RefObject<HTMLFormElement | null>;
  readonly submit: (event: FormEvent<HTMLFormElement>) => Promise<boolean | undefined>;
  /** Runs the reload that failed after a save. */
  readonly retryReload: () => Promise<void>;
};

/** The edited seed mixture and its save. */
export function useSeedMixtureForm({
  catalogue,
  current,
  readOnly,
  onSave,
  onCancel,
}: SeedMixtureFormOptions): SeedMixtureForm {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [draft, setDraft] = useState<SeedMixtureDetails>(() => ({
    name: current?.name ?? '',
    notes: current?.notes ?? '',
    components: current
      ? structuredClone(current.components)
      : [{ cropId: catalogue.plants[0]?.id ?? '', cultivarId: null, percentage: 100 }],
  }));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState<() => Promise<void>>();
  const [message, setMessage] = useState('');
  const [originalFields, setOriginalFields] = useState(() => fieldsKey(draft));
  const form = useFormLeave({
    dirty: !readOnly && fieldsKey(draft) !== originalFields,
    pending,
    submit,
    discard: onCancel,
  });
  // A change, or a new save, drops the saved message.
  function change(values: Partial<SeedMixtureDetails>) {
    setMessage('');
    setDraft((previous) => ({ ...previous, ...values }));
  }
  function update(index: number, values: Partial<SeedMixtureComponent>) {
    setMessage('');
    setDraft((previous) => ({
      ...previous,
      components: previous.components.map((item, i) => (i === index ? { ...item, ...values } : item)),
    }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || readOnly || refresh) return;
    const details = { name: draft.name, notes: draft.notes, components: draft.components },
      problem = validateSeedMixture(details, t);
    if (problem) {
      setError(problem);
      return;
    }
    setPending(true);
    setError('');
    setMessage('');
    try {
      const reload = await onSave(details);
      setRefresh(() => reload);
      setOriginalFields(fieldsKey(draft));
      try {
        await reload();
        setRefresh(undefined);
        setMessage(t('translation.catalogueSaved'));
        return true;
      } catch (problem) {
        setError(reloadFailure(problem, t));
      }
    } catch (failure) {
      setError(catalogueErrorMessage(failure, t));
    } finally {
      setPending(false);
    }
  }
  async function retryReload() {
    if (!refresh) return;
    setPending(true);
    try {
      await refresh();
      setRefresh(undefined);
      setError('');
      setMessage(t('translation.catalogueSaved'));
    } catch (problem) {
      setError(reloadFailure(problem, t));
    } finally {
      setPending(false);
    }
  }
  return { draft, change, update, pending, error, message, reloadNeeded: !!refresh, form, submit, retryReload };
}

// What the form compares to tell whether it has unsaved changes.
function fieldsKey({ name, notes, components }: SeedMixtureDetails): string {
  return JSON.stringify([name, notes, components]);
}

// Why the saved mixture could not be shown again: gone since the save, or the reload failed.
function reloadFailure(problem: unknown, t: Translator): string {
  return problem instanceof GardenStorageError && problem.translationKey === 'catalogue.mixtureUnavailable'
    ? storageErrorText(problem, t)
    : t('translation.savedRefreshFailed');
}
