/*
 * Loads a composter's fill readings up to the inspected day and records a new fill level
 * through useSave. A reading refused because another one was recorded first turns into a
 * conflict that only a refresh clears; a retried save, even from the form opened again,
 * reuses its request id.
 */

import { useEffect, useState } from 'react';

import type { FillLevel } from '@/domain/layout/composter';
import { loadFillReadings, recordFillReading } from '@/features/composters/api/composterRepository';
import type { FillPage, FillReading, RecordedLayout } from '@/features/composters/api/composterRepository';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';

// A reading as it is sent: the layout it was chosen on, the latest reading it replaces, its level.
type FillChoice = { readonly layout: RecordedLayout; readonly expected: string | null; readonly percent: FillLevel };

/** The composter whose readings are shown, and what the fill form may do. */
export type FillOptions = {
  gardenId: string;
  binId: string;
  day: string;
  layout?: RecordedLayout;
  disabled?: boolean;
  onRefresh?: () => Promise<void>;
};

/**
 * The readings, the level chosen in the form and what loading and saving report. `percent` is the
 * latest reading's level, absent before the first one; `selected` is absent until a level is chosen.
 */
export type FillReadings = {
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

export function useFillReadings({ gardenId, binId, day, layout, disabled, onRefresh }: FillOptions): FillReadings {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [page, setPage] = useState<FillPage>();
  const [choice, setChoice] = useState<FillLevel>();
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [loadError, setLoadError] = useState('');
  const recording = useSave<FillChoice, FillReading>({
    name: 'fill reading',
    requestIds: 1,
    key: ({ layout: seen, expected, percent: level }) =>
      JSON.stringify([gardenId, binId, seen.id, seen.version, expected, level, day]),
    save: ({ layout: seen, expected, percent: level }, [requestId]) =>
      recordFillReading({ gardenId, binId, layout: seen }, { expected, requestId, percent: level, day }),
  });
  const latest = page?.readings[0];
  const percent = latest?.percent;
  const selected = choice ?? percent;
  const saving = recording.pending;
  const error = recording.failure ? errorText(recording.failure, t) : loadError;

  useEffect(() => {
    let active = true;
    loadFillReadings(gardenId, binId, day)
      .then((value) => {
        if (active) setPage(value);
      })
      .catch((problem: unknown) => {
        if (active) setLoadError(errorText(problem, t));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gardenId, binId, day, t]);

  function choose(level: FillLevel | undefined) {
    setChoice(level);
    setSaved(false);
    setLoadError('');
    recording.clear();
  }

  async function load(older = false) {
    setLoading(true);
    setLoadError('');
    recording.clear();
    try {
      if (conflict) await onRefresh?.();
      const next = await loadFillReadings(gardenId, binId, day, older ? page?.readings.at(-1)?.order : undefined);
      setPage(older ? { ...next, readings: [...(page?.readings ?? []), ...next.readings] } : next);
      if (!older) {
        setChoice(undefined);
        setConflict(false);
      }
    } catch (problem) {
      setLoadError(errorText(problem, t));
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (!layout || disabled || !page || selected === undefined || selected === percent || loading || conflict) return;
    setLoadError('');
    const outcome = await recording.run({ layout, expected: latest?.id ?? null, percent: selected });
    if (outcome.status === 'saved') {
      setPage({ ...page, readings: [outcome.result, ...page.readings] });
      setChoice(undefined);
      setSaved(true);
    } else if (outcome.status === 'failed') setConflict(outcome.failure.kind === 'conflict');
  }

  return { page, percent, selected, loading, saving, saved, conflict, error, choose, load, save };
}
