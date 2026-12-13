import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { GardenDocument, GardenSummary } from '@/domain/gardens/gardenDocument';
import { storageErrorText, gardenStorageError } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/PageBackNavigation';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';

import { GardenCreateForm } from './GardenCreateForm';

type GardensPickerProps = {
  gardens: GardenSummary[];
  currentId?: string;
  onChoose: (id: string) => Promise<void>;
  onCreate: (document: GardenDocument) => Promise<void>;
  onPendingChange: (pending: boolean) => void;
  userId: string;
  onRefresh: () => Promise<void>;
  onCreatingChange?: (creating: boolean) => void;
};

export function GardensPicker({
  gardens,
  currentId,
  onChoose,
  onCreate,
  onPendingChange,
  userId,
  onRefresh,
  onCreatingChange,
}: GardensPickerProps) {
  const { t } = useI18n();
  const [creating, setCreating] = useState(gardens.length === 0);
  useLayoutEffect(() => {
    onCreatingChange?.(creating);
  }, [creating, onCreatingChange]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const [refreshing, setRefreshing] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setRefreshing(true);
    setError('');
    void onRefresh()
      .catch((problem) => {
        if (alive) setError(storageErrorText(gardenStorageError(problem), t));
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
        <p role="alert" className="text-sm text-red-700 empty:hidden dark:text-red-400">
          {error}
        </p>
        <GardenCreateForm onCreate={(document) => run(() => onCreate(document))} />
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
              <span className="block text-xs text-stone-600 dark:text-stone-400">
                {garden.dimensions.widthCm} × {garden.dimensions.lengthCm} cm ·{' '}
                {garden.ownerId === userId ? t('workspace.ownGarden') : t('workspace.sharedGarden')}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p role="alert" className="text-sm text-red-700 empty:hidden dark:text-red-400">
        {error}
      </p>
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
