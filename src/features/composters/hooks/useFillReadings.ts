/*
 * Loads a composter's fill readings up to the inspected day and records a new fill level. A
 * reading refused because another one was recorded first turns into a conflict that only a
 * refresh clears; a retried save reuses its request id.
 */

import { useEffect, useRef, useState } from 'react';

import type { FillLevel } from '@/domain/layout/composter';
import { loadFillReadings, recordFillReading } from '@/features/composters/api/composterRepository';
import type { FillPage, RecordedLayout } from '@/features/composters/api/composterRepository';
import { toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

// A save in flight, and whether the last one succeeded; choosing another level clears "saved".
type SaveStatus = 'idle' | 'saving' | 'saved';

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
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ key: string; id: string }>(null);
  const latest = page?.readings[0];
  const percent = latest?.percent;
  const selected = choice ?? percent;
  const saving = saveStatus === 'saving';
  const saved = saveStatus === 'saved';

  useEffect(() => {
    let active = true;
    loadFillReadings(gardenId, binId, day)
      .then((value) => {
        if (active) setPage(value);
      })
      .catch(() => {
        if (active) setError(t('composter.loadFailed'));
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
    setSaveStatus((status) => (status === 'saved' ? 'idle' : status));
    setError('');
  }

  async function load(older = false) {
    setLoading(true);
    setError('');
    try {
      if (conflict) await onRefresh?.();
      const next = await loadFillReadings(gardenId, binId, day, older ? page?.readings.at(-1)?.order : undefined);
      setPage(older ? { ...next, readings: [...(page?.readings ?? []), ...next.readings] } : next);
      if (!older) {
        request.current = null;
        setChoice(undefined);
        setConflict(false);
      }
    } catch {
      setError(t('composter.loadFailed'));
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (!layout || disabled || !page || selected === undefined || selected === percent || saving || loading || conflict)
      return;
    const key = JSON.stringify([layout.id, layout.version, latest?.id, selected]);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    setSaveStatus('saving');
    setError('');
    try {
      const reading = await recordFillReading(
        { gardenId, binId, layout },
        { expected: latest?.id ?? null, requestId: request.current.id, percent: selected, day },
      );
      setPage({ ...page, readings: [reading, ...page.readings] });
      setChoice(undefined);
      setSaveStatus('saved');
      request.current = null;
    } catch (problem) {
      const stale = toDataError(problem).kind === 'conflict';
      setSaveStatus('idle');
      setConflict(stale);
      setError(t(stale ? 'composter.conflict' : 'composter.saveFailed'));
    }
  }

  return { page, percent, selected, loading, saving, saved, conflict, error, choose, load, save };
}
