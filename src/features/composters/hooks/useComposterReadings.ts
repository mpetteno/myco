/*
 * A composter's fill readings up to the day shown, read through the store of loaded data a
 * page at a time, and a new fill level recorded through useSave. A reading refused because
 * another one was recorded first turns into a conflict that only a refresh clears; a retried
 * save, even from the form opened again, reuses its request id. A failed save marks the readings
 * out of date, so the store reads them again on its next read: a form opened again, a focus or
 * a reconnect. A refresh reads the latest page again and drops the older ones shown. Nothing is
 * read while the screen is hidden. See docs/architecture.md, "Loaded data".
 */

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { InfiniteData } from '@tanstack/react-query';
import { useContext, useState } from 'react';

import type { FillLevel } from '@/domain/layout/composter';
import { loadComposterReadings, recordComposterReading } from '@/features/composters/api/composterRepository';
import { composterReadingsKey, composterReadingsQuery } from '@/features/composters/api/queries';
import type { FillPage, ComposterReading, RecordedLayout } from '@/features/composters/types/composterReadings';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

// A reading as it is sent: the layout it was chosen on, the latest reading it replaces, its level.
type FillChoice = { readonly layout: RecordedLayout; readonly expected: string | null; readonly percent: FillLevel };

// The readings as the store keeps them: the pages read so far, and where each one started.
type FillPages = InfiniteData<FillPage, number | undefined>;

/** The composter whose readings are shown, and what the fill form may do. */
export type FillOptions = {
  gardenId: string;
  composterId: string;
  day: string;
  layout?: RecordedLayout;
  disabled?: boolean;
  onRefresh?: () => Promise<void>;
};

/**
 * The readings, the level chosen in the form and what loading and saving report. `percent` is the
 * latest reading's level, absent before the first one; `selected` is absent until a level is chosen.
 */
export type ComposterReadings = {
  page?: FillPage;
  percent?: FillLevel;
  selected?: FillLevel;
  loading: boolean;
  saving: boolean;
  saved: boolean;
  conflict: boolean;
  error: string;
  choose: (level: FillLevel | undefined) => void;
  load: (older?: boolean) => Promise<void>;
  save: () => Promise<void>;
};

export function useComposterReadings({
  gardenId,
  composterId,
  day,
  layout,
  disabled,
  onRefresh,
}: FillOptions): ComposterReadings {
  const { t } = useI18n();
  const client = useQueryClient();
  const shown = useContext(ScreenShownScope);
  const read = useInfiniteQuery({ ...composterReadingsQuery(gardenId, composterId, day), enabled: shown });
  const [choice, setChoice] = useState<FillLevel>();
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const recording = useSave<FillChoice, ComposterReading>({
    name: 'fill reading',
    requestIds: 1,
    key: ({ layout: seen, expected, percent: level }) =>
      JSON.stringify([gardenId, composterId, seen.id, seen.version, expected, level, day]),
    save: ({ layout: seen, expected, percent: level }, [requestId]) =>
      recordComposterReading({ gardenId, composterId, layout: seen }, { expected, requestId, percent: level, day }),
  });
  // Reading older readings, or the latest page again: one at a time, its failure held.
  const reading = useSave<boolean, void>({
    name: 'fill readings read',
    save: (older) => (older ? readOlder() : readAgain()),
  });
  const pages = read.data?.pages;
  const page = pages && { readings: pages.flatMap((each) => each.readings), hasMore: !!pages.at(-1)?.hasMore };
  const latest = page?.readings[0];
  const percent = latest?.percent;
  const selected = choice ?? percent;
  const loading = read.isPending || reading.pending;
  const saving = recording.pending;
  const failure = recording.failure ?? reading.failure ?? (page || reading.pending ? undefined : read.error);
  const error = failure ? errorText(failure, t) : '';

  async function readOlder() {
    await read.fetchNextPage({ throwOnError: true });
  }

  // After a conflict the layout is read again first: the reading is made against it.
  async function readAgain() {
    if (conflict) await onRefresh?.();
    await client.cancelQueries({ queryKey: composterReadingsKey(gardenId, composterId, day), exact: true });
    const first = await loadComposterReadings(gardenId, composterId, day);
    client.setQueryData<FillPages>(composterReadingsKey(gardenId, composterId, day), {
      pages: [first],
      pageParams: [undefined],
    });
  }

  function choose(level: FillLevel | undefined) {
    setChoice(level);
    setSaved(false);
    recording.clear();
    reading.clear();
  }

  async function load(older = false) {
    recording.clear();
    const outcome = await reading.run(older);
    if (outcome.status === 'saved' && !older) {
      setChoice(undefined);
      setConflict(false);
    }
  }

  async function save() {
    if (!layout || disabled || !page || selected === undefined || selected === percent || loading || conflict) return;
    reading.clear();
    const outcome = await recording.run({ layout, expected: latest?.id ?? null, percent: selected });
    if (outcome.status === 'saved') {
      await client.cancelQueries({ queryKey: composterReadingsKey(gardenId, composterId, day), exact: true });
      client.setQueryData<FillPages>(
        composterReadingsKey(gardenId, composterId, day),
        (held) => held && withReading(held, outcome.result),
      );
      setChoice(undefined);
      setSaved(true);
    } else if (outcome.status === 'failed') {
      setConflict(outcome.failure.kind === 'conflict');
      // Another reading came first, or the answer was lost after the reading was made: the
      // store's next read of them, from this form or one opened again, reads them anew.
      await client.invalidateQueries({
        queryKey: composterReadingsKey(gardenId, composterId, day),
        exact: true,
        refetchType: 'none',
      });
    }
  }

  return { page, percent, selected, loading, saving, saved, conflict, error, choose, load, save };
}

// The pages with `reading` put first, as the latest. A retry answered with a reading the store
// has read again meanwhile is that reading: it is listed once.
function withReading(held: FillPages, reading: ComposterReading): FillPages {
  const pages = held.pages.map((page) => ({
    ...page,
    readings: page.readings.filter((each) => each.id !== reading.id),
  }));
  const [first, ...rest] = pages;
  if (!first) return held;
  return { ...held, pages: [{ ...first, readings: [reading, ...first.readings] }, ...rest] };
}
