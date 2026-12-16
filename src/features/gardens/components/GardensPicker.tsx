import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import type { GardenDocument, GardenSummary } from '@/domain/gardens/gardenDocument';
import { storageErrorText, gardenStorageError } from '@/shared/errors/gardenErrors';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/pageBackContext';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { mutedText } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';

import { GardenCreateForm } from './GardenCreateForm';

type GardensPickerProps = {
  gardens: readonly GardenSummary[];
  currentId?: string;
  onChoose: (id: string) => Promise<void>;
  /** Creates the garden under `id`, which a retry of the same form repeats. */
  onCreate: (document: GardenDocument, id: string) => Promise<void>;
  onPendingChange: (pending: boolean) => void;
  userId: string;
  onRefresh: () => Promise<void>;
  /** Whether the picker opens on the form for a new garden (with no gardens it always does), and who hears it switch. */
  creating?: { initial: boolean; onChange: (creating: boolean) => void };
};

export function GardensPicker({
  gardens,
  currentId,
  onChoose,
  onCreate,
  onPendingChange,
  userId,
  onRefresh,
  creating: creatingForm,
}: GardensPickerProps) {
  // The React Compiler cannot compile this: a `try` without `catch`.
  'use no memo';
  const { t } = useI18n();
  const [creating, setCreating] = useState(!!creatingForm?.initial || gardens.length === 0);
  const onCreatingChange = creatingForm?.onChange;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const [refreshing, setRefreshing] = useState(true);
  const [attempt, setAttempt] = useState(0);
  // A new read starts: show it as one, as the read's effect is about to begin it.
  if (useChanged([onRefresh, attempt])) {
    setRefreshing(true);
    setError('');
  }
  const failed = useEffectEvent((problem: unknown) => setError(storageErrorText(gardenStorageError(problem), t)));
  useLayoutEffect(() => {
    onCreatingChange?.(creating);
  }, [creating, onCreatingChange]);
  useEffect(() => {
    let alive = true;
    void onRefresh()
      .catch((problem) => {
        if (alive) failed(problem);
      })
      .finally(() => {
        if (alive) setRefreshing(false);
      });
    return () => {
      alive = false;
    };
  }, [onRefresh, attempt]);
  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    onPendingChange(true);
    setError('');
    try {
      await action();
    } finally {
      busy.current = false;
      setPending(false);
      onPendingChange(false);
    }
  }
  async function choose(id: string) {
    try {
      await run(() => onChoose(id));
    } catch (problem) {
      setError(storageErrorText(gardenStorageError(problem), t));
    }
  }
  if (refreshing)
    return (
      <p role="status" className="text-sm">
        {t('workspace.refreshingGardens')}
      </p>
    );
  if (creating)
    return (
      <div className="space-y-4">
        {gardens.length > 0 && <CreateGardenBack disabled={pending} onBack={() => setCreating(false)} />}
        <ErrorText role="alert">{error}</ErrorText>
        <GardenCreateForm onCreate={(document, id) => run(() => onCreate(document, id))} />
      </div>
    );
  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {gardens.map((garden) => (
          <li key={garden.id}>
            <button
              type="button"
              disabled={pending}
              aria-pressed={currentId === garden.id}
              onClick={() => void choose(garden.id)}
              className="min-h-14 w-full cursor-pointer rounded-lg border border-stone-300 p-3 text-left focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 aria-pressed:border-green-600 dark:border-stone-700"
            >
              <span className="block font-medium break-words">{garden.name}</span>
              <span className={`block text-xs ${mutedText}`}>
                {garden.dimensions.widthCm} × {garden.dimensions.lengthCm} cm ·{' '}
                {garden.ownerId === userId ? t('workspace.ownGarden') : t('workspace.sharedGarden')}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <ErrorText role="alert">{error}</ErrorText>
      <Button disabled={pending} onClick={() => setCreating(true)}>
        {t('workspace.createAnotherGarden')}
      </Button>
      <Button variant="secondary" disabled={pending} onClick={() => setAttempt((value) => value + 1)}>
        {t('workspace.refreshGardens')}
      </Button>
    </div>
  );
}

function CreateGardenBack({ onBack, disabled }: { onBack: () => void; disabled: boolean }) {
  const { t } = useI18n();
  const inHeader = usePageBackAction({ label: t('catalogue.backToGardens'), onClick: onBack, disabled });
  return inHeader ? null : (
    <BackButton label={t('catalogue.backToGardens')} onClick={onBack} disabled={disabled} showLabel />
  );
}
