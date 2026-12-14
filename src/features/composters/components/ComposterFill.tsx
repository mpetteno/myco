import { useEffect, useRef, useState } from 'react';

import { fillLevels } from '@/domain/layout/composter';
import type { FillLevel } from '@/domain/layout/composter';
import { loadFillReadings, recordFillReading } from '@/features/composters/api/composterRepository';
import type { FillPage, RecordedLayout } from '@/features/composters/api/composterRepository';
import { changedElsewhere } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { SelectField } from '@/shared/ui/SelectField';
import { FULL_PERCENT } from '@/shared/units/percent';

export function ComposterFill({
  gardenId,
  binId,
  day,
  layout,
  disabled,
  onRefresh,
}: {
  gardenId: string;
  binId: string;
  day: string;
  layout?: RecordedLayout;
  disabled?: boolean;
  onRefresh?: () => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const [page, setPage] = useState<FillPage>();
  const [choice, setChoice] = useState<FillLevel>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ key: string; id: string }>(null);
  const formatLevel = new Intl.NumberFormat(locale, { style: 'percent' });
  const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const latest = page?.readings[0];
  const percent = latest?.percent ?? 0;
  const selected = choice ?? percent;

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
    if (!layout || disabled || !page || selected === percent || saving || loading || conflict) return;
    const key = JSON.stringify([layout.id, layout.version, latest?.id, selected]);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const reading = await recordFillReading(
        gardenId,
        binId,
        layout,
        latest?.id ?? null,
        request.current.id,
        selected,
        day,
      );
      setPage({ ...page, readings: [reading, ...page.readings] });
      setChoice(undefined);
      setSaved(true);
      request.current = null;
    } catch (problem) {
      const stale = changedElsewhere(problem);
      setConflict(stale);
      setError(t(stale ? 'composter.conflict' : 'composter.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-3 border-t border-stone-200 pt-4 dark:border-stone-800">
      {page &&
        (layout ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <SelectField
              id="composter-fill-level"
              label={t('composter.filled')}
              value={selected}
              disabled={disabled || loading || saving || conflict}
              onChange={(event) => {
                setChoice(fillLevels.find((level) => level === Number(event.target.value)));
                setSaved(false);
                setError('');
              }}
            >
              {fillLevels.map((level) => (
                <option key={level} value={level}>
                  {formatLevel.format(level / FULL_PERCENT)}
                </option>
              ))}
            </SelectField>
            <Button type="submit" disabled={disabled || loading || saving || conflict || selected === percent}>
              {t('composter.saveReading')}
            </Button>
          </form>
        ) : (
          <p className="text-sm">
            {t('composter.filled')} · {formatLevel.format(percent / FULL_PERCENT)}
          </p>
        ))}
      {loading && (
        <p role="status" className="text-sm">
          {t('composter.loading')}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm">
          {t('composter.saved')}
        </p>
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {(conflict || (!page && error)) && (
        <Button type="button" variant="secondary" disabled={loading || disabled} onClick={() => void load()}>
          {t('timeline.refresh')}
        </Button>
      )}
      {page && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">{t('composter.history')}</h3>
          {page.readings.length ? (
            <ul className="space-y-1 text-sm">
              {page.readings.map((reading) => (
                <li key={reading.id} className="flex flex-wrap justify-between gap-x-2">
                  <time dateTime={reading.recordedAt}>{formatDate.format(new Date(reading.recordedAt))}</time>
                  <span>{formatLevel.format(reading.percent / FULL_PERCENT)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">{t('composter.noReadings')}</p>
          )}
          {page.hasMore && (
            <Button
              type="button"
              variant="secondary"
              disabled={loading || saving || conflict}
              onClick={() => void load(true)}
            >
              {t('composter.loadMore')}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
