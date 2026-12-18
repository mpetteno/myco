import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';

import type { GardenDocument, GardenSummary } from '@/domain/gardens/gardenDocument';
import { useCoveredRegions } from '@/features/gardens/hooks/useCoveredRegions';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { errorText } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/pageBackContext';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { ListRow } from '@/shared/ui/ListRow';
import { StatusText } from '@/shared/ui/StatusText';

import { GardenCreateForm } from './GardenCreateForm';

type GardensPickerProps = {
  gardens: readonly GardenSummary[];
  currentId?: string;
  onChoose: (id: string) => Promise<void>;
  /** Creates the garden under `id`, which a retry of the same form repeats. */
  onCreate: (document: GardenDocument, id: string) => Promise<void>;
  onPendingChange: (pending: boolean) => void;
  onRefresh: () => Promise<void>;
  /**
   * Whether the picker opens on the form for a new garden (with no gardens it always does), who
   * hears it switch, and what the list shows in place of the way to the form while no region has
   * a planting calendar: then the form never opens.
   */
  creating?: { initial: boolean; onChange: (creating: boolean) => void; withoutCalendars?: ReactNode };
};

export function GardensPicker({
  gardens,
  currentId,
  onChoose,
  onCreate,
  onPendingChange,
  onRefresh,
  creating: creatingForm,
}: GardensPickerProps) {
  const { t } = useI18n();
  const userId = useSignedInUser().id;
  const [chosenForm, setCreating] = useState(!!creatingForm?.initial || gardens.length === 0);
  // With no region covered by the planting calendar, the database refuses every new garden.
  const noRegion = useCoveredRegions().none;
  const creating = chosenForm && !noRegion;
  const onCreatingChange = creatingForm?.onChange;
  // A garden is being opened or made: the workspace hears it too.
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const choosing = useSave<string, void>({ name: 'garden choice', save: (id) => told(onChoose(id)) });
  const [refreshing, setRefreshing] = useState(true);
  const [attempt, setAttempt] = useState(0);
  // A new read starts: show it as one, as the read's effect is about to begin it.
  if (useChanged([onRefresh, attempt])) {
    setRefreshing(true);
    setError('');
  }
  const failed = useEffectEvent((problem: unknown) => setError(errorText(problem, t)));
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
  function told(work: Promise<void>): Promise<void> {
    setPending(true);
    onPendingChange(true);
    setError('');
    return work.finally(() => {
      setPending(false);
      onPendingChange(false);
    });
  }
  async function choose(id: string) {
    const outcome = await choosing.run(id);
    if (outcome.status === 'failed') setError(errorText(outcome.failure, t));
  }
  if (refreshing) return <StatusText>{t('workspace.refreshingGardens')}</StatusText>;
  if (creating)
    return (
      <div className="space-y-4">
        {gardens.length > 0 && <CreateGardenBack disabled={pending} onBack={() => setCreating(false)} />}
        <ErrorText role="alert">{error}</ErrorText>
        <GardenCreateForm onCreate={(document, id) => told(onCreate(document, id))} />
      </div>
    );
  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {gardens.map((garden) => (
          <li key={garden.id}>
            <ListRow
              title={garden.name}
              detail={`${garden.dimensions.widthCm} × ${garden.dimensions.lengthCm} cm · ${t(garden.ownerId === userId ? 'workspace.ownGarden' : 'workspace.sharedGarden')}`}
              disabled={pending}
              aria-pressed={currentId === garden.id}
              onClick={() => void choose(garden.id)}
            />
          </li>
        ))}
      </ul>
      <ErrorText role="alert">{error}</ErrorText>
      {noRegion ? (
        creatingForm?.withoutCalendars
      ) : (
        <Button disabled={pending} onClick={() => setCreating(true)}>
          {t('workspace.createAnotherGarden')}
        </Button>
      )}
      <Button variant="secondary" disabled={pending} onClick={() => setAttempt((value) => value + 1)}>
        {t('workspace.refreshGardens')}
      </Button>
    </div>
  );
}

// Back from the create form asks first, as any move away from a form with typed changes does.
function CreateGardenBack({ onBack: leave, disabled }: { onBack: () => void; disabled: boolean }) {
  const onBack = useGuardedBack(leave);
  const { t } = useI18n();
  const inHeader = usePageBackAction({ label: t('catalogue.backToGardens'), onClick: onBack, disabled });
  return inHeader ? null : (
    <BackButton label={t('catalogue.backToGardens')} onClick={onBack} disabled={disabled} showLabel />
  );
}
