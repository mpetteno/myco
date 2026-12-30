import { useEffect, useEffectEvent, useState } from 'react';
import type { ReactNode } from 'react';

import type { GardenDocument, GardenListItem, SavedGarden } from '@/domain/gardens/gardenDocument';
import { useCoveredRegions } from '@/features/gardens/hooks/useCoveredRegions';
import type { GardenListState, GardenListView } from '@/features/gardens/types/gardenListState';
import type { NewGarden } from '@/features/gardens/types/newGarden';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { errorText, toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PageBack } from '@/shared/navigation/PageBack';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { ListRow } from '@/shared/ui/ListRow';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';
import { formatSize } from '@/shared/units/length';

import { GardenCreateForm } from './GardenCreateForm';
import { GardenImportAction } from './GardenImportAction';

/** The ways to open a garden from the list. Each closes the list once the garden is open. */
export type GardenWays = {
  /** Opens a garden, or loads the open one again. */
  readonly onChoose: (id: string) => Promise<void>;
  /** Creates the garden under `id`, which a retry of the same form repeats. */
  readonly onCreate: (document: GardenDocument, id: string) => Promise<void>;
  /** Opens the garden an import made. */
  readonly onImported: (garden: SavedGarden) => void;
};

type GardensPickerProps = {
  gardens: readonly GardenListItem[];
  currentId?: string;
  /** What the list shows: the gardens, or the form for a new one. */
  list: GardenListView;
  /** Shows the gardens or the form, or closes the list. */
  onList: (next: GardenListState) => void;
  ways: GardenWays;
  onRefresh: () => Promise<void>;
  /** What the list shows in place of the way to the form while no region has a planting calendar: then the form never opens. */
  withoutCalendars?: ReactNode;
};

// The read of the list that opening it starts, and Refresh starts again; once it has answered,
// its failure, until a choice or a new garden starts.
type ListRead = { readonly status: 'reading' } | { readonly status: 'answered'; readonly failure?: DataError };

/**
 * The person's gardens in a sheet, to open one or to make one. The sheet is titled for what it
 * shows, fills a phone's screen on the form, and stays open while a garden is opened or made. The
 * gardens known already show while the list is read again. The open garden is marked, and choosing
 * it only closes the list: what others changed in it is loaded by a button of its own.
 * The line under the gardens says the last thing that failed there, a choice or the list's read:
 * Refresh, a choice and a new garden each start without it.
 */
export function GardensPicker({
  gardens,
  currentId,
  list,
  onList,
  ways: { onChoose, onCreate, onImported },
  onRefresh,
  withoutCalendars,
}: GardensPickerProps) {
  const { t, locale } = useI18n();
  const userId = useSignedInUser().id;
  // With no region covered by the planting calendar, the database refuses every new garden.
  const noRegion = useCoveredRegions().none;
  const creating = list === 'newGarden' && !noRegion;
  const [read, setRead] = useState<ListRead>({ status: 'reading' });
  const [attempt, setAttempt] = useState(0);
  const forgetReadFailure = () =>
    setRead((current) => (current.status === 'answered' ? { status: 'answered' } : current));
  const choosing = useSave<string, void>({
    name: 'garden choice',
    save: (id) => {
      forgetReadFailure();
      return onChoose(id);
    },
  });
  const create = useSave<NewGarden, void>({
    name: 'garden creation',
    save: ({ document, id }) => {
      forgetReadFailure();
      choosing.clear();
      return onCreate(document, id);
    },
  });
  // A garden is being opened or made.
  const pending = choosing.pending || create.pending;
  // A new read starts: show it as one, as the read's effect is about to begin it.
  if (useChanged([attempt])) setRead({ status: 'reading' });
  const refresh = useEffectEvent(() => onRefresh());
  useEffect(() => {
    let alive = true;
    refresh().then(
      () => {
        if (alive) setRead({ status: 'answered' });
      },
      (problem: unknown) => {
        if (alive) setRead({ status: 'answered', failure: toDataError(problem) });
      },
    );
    return () => {
      alive = false;
    };
  }, [attempt]);
  const failure = choosing.failure ?? (read.status === 'answered' ? read.failure : undefined);
  const error = failure ? errorText(failure, t) : '';
  // Refresh reads the list again, and drops what a choice said.
  function readAgain() {
    choosing.clear();
    setAttempt((value) => value + 1);
  }
  const content = creating ? (
    <div className="space-y-4">
      {gardens.length > 0 && <PageBack label={t('gardens.back')} disabled={pending} onBack={() => onList('gardens')} />}
      <ErrorText role="alert">{error}</ErrorText>
      <GardenCreateForm create={create} />
    </div>
  ) : (
    <div className="space-y-4">
      <ul className="space-y-2">
        {gardens.map((garden) => (
          <li key={garden.id}>
            <ListRow
              title={garden.name}
              detail={`${formatSize(garden.dimensions, locale)} · ${t(garden.ownerId === userId ? 'gardens.own' : 'gardens.shared')}`}
              disabled={pending}
              mark={currentId === garden.id ? t('gardens.openNow') : undefined}
              aria-current={currentId === garden.id ? 'true' : undefined}
              onClick={() => (currentId === garden.id ? onList('closed') : void choosing.run(garden.id))}
            />
          </li>
        ))}
      </ul>
      <ErrorText role="alert">{error}</ErrorText>
      {noRegion ? (
        withoutCalendars
      ) : (
        <>
          <Button disabled={pending} onClick={() => onList('newGarden')}>
            {t('gardens.createAnother')}
          </Button>
          <GardenImportAction disabled={pending} onImported={onImported} />
        </>
      )}
      {currentId !== undefined && (
        <Button variant="secondary" disabled={pending} onClick={() => void choosing.run(currentId)}>
          {t('gardens.reload')}
        </Button>
      )}
      <Button variant="secondary" disabled={pending} onClick={readAgain}>
        {t('gardens.refresh')}
      </Button>
      <StatusText>{read.status === 'reading' && t('gardens.refreshing')}</StatusText>
    </div>
  );
  return (
    <Sheet
      title={t(creating ? 'gardens.create' : 'gardens.yours')}
      dismissible={!pending}
      onClose={() => onList('closed')}
      full={creating}
      page={creating ? 'newGarden' : 'gardens'}
    >
      {content}
    </Sheet>
  );
}
