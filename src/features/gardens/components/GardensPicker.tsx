import { useEffect, useEffectEvent, useState } from 'react';
import type { ReactNode } from 'react';

import type { GardenDocument, GardenSummary } from '@/domain/gardens/gardenDocument';
import { useCoveredRegions } from '@/features/gardens/hooks/useCoveredRegions';
import type { NewGarden } from '@/features/gardens/types/newGarden';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { errorText, toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/pageBackContext';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { ListRow } from '@/shared/ui/ListRow';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';

import { GardenCreateForm } from './GardenCreateForm';

type GardensPickerProps = {
  gardens: readonly GardenSummary[];
  currentId?: string;
  /** What the list shows: the gardens, or the form for a new one (with no gardens, always the form). */
  list: 'gardens' | 'newGarden';
  /** Shows the gardens or the form, or closes the list. */
  onList: (next: 'gardens' | 'newGarden' | 'closed') => void;
  onChoose: (id: string) => Promise<void>;
  /** Creates the garden under `id`, which a retry of the same form repeats. */
  onCreate: (document: GardenDocument, id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  /** What the list shows in place of the way to the form while no region has a planting calendar: then the form never opens. */
  withoutCalendars?: ReactNode;
};

// The read of the list that opening it starts, and Refresh starts again.
type ListRead = { readonly status: 'reading' | 'read' } | { readonly status: 'failed'; readonly failure: DataError };

/**
 * The person's gardens in a sheet, to open one or to make one. The sheet is titled for what it
 * shows, fills a phone's screen on the form, and stays open while a garden is opened or made.
 */
export function GardensPicker({
  gardens,
  currentId,
  list,
  onList,
  onChoose,
  onCreate,
  onRefresh,
  withoutCalendars,
}: GardensPickerProps) {
  const { t } = useI18n();
  const userId = useSignedInUser().id;
  // With no region covered by the planting calendar, the database refuses every new garden.
  const noRegion = useCoveredRegions().none;
  const creating = (list === 'newGarden' || gardens.length === 0) && !noRegion;
  const choosing = useSave<string, void>({ name: 'garden choice', save: onChoose });
  const create = useSave<NewGarden, void>({
    name: 'garden creation',
    save: ({ document, id }) => onCreate(document, id),
  });
  // A garden is being opened or made.
  const pending = choosing.pending || create.pending;
  const [read, setRead] = useState<ListRead>({ status: 'reading' });
  const [attempt, setAttempt] = useState(0);
  // A new read starts: show it as one, as the read's effect is about to begin it.
  if (useChanged([attempt])) setRead({ status: 'reading' });
  const refresh = useEffectEvent(() => onRefresh());
  useEffect(() => {
    let alive = true;
    refresh().then(
      () => {
        if (alive) setRead({ status: 'read' });
      },
      (problem: unknown) => {
        if (alive) setRead({ status: 'failed', failure: toDataError(problem) });
      },
    );
    return () => {
      alive = false;
    };
  }, [attempt]);
  const failure = choosing.failure ?? (read.status === 'failed' ? read.failure : undefined);
  const error = failure ? errorText(failure, t) : '';
  let content: ReactNode;
  if (read.status === 'reading') content = <StatusText>{t('workspace.refreshingGardens')}</StatusText>;
  else if (creating)
    content = (
      <div className="space-y-4">
        {gardens.length > 0 && <CreateGardenBack disabled={pending} onBack={() => onList('gardens')} />}
        <ErrorText role="alert">{error}</ErrorText>
        <GardenCreateForm create={create} />
      </div>
    );
  else
    content = (
      <div className="space-y-4">
        <ul className="space-y-2">
          {gardens.map((garden) => (
            <li key={garden.id}>
              <ListRow
                title={garden.name}
                detail={`${garden.dimensions.widthCm} × ${garden.dimensions.lengthCm} cm · ${t(garden.ownerId === userId ? 'workspace.ownGarden' : 'workspace.sharedGarden')}`}
                disabled={pending}
                aria-pressed={currentId === garden.id}
                onClick={() => void choosing.run(garden.id)}
              />
            </li>
          ))}
        </ul>
        <ErrorText role="alert">{error}</ErrorText>
        {noRegion ? (
          withoutCalendars
        ) : (
          <Button disabled={pending} onClick={() => onList('newGarden')}>
            {t('workspace.createAnotherGarden')}
          </Button>
        )}
        <Button variant="secondary" disabled={pending} onClick={() => setAttempt((value) => value + 1)}>
          {t('workspace.refreshGardens')}
        </Button>
      </div>
    );
  return (
    <Sheet
      title={t(creating ? 'workspace.createGarden' : 'workspace.yourGardens')}
      dismissible={!pending}
      onClose={() => onList('closed')}
      full={creating}
    >
      {content}
    </Sheet>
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
