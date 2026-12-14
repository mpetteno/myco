import { useState } from 'react';

import type { BedBounds } from '@/domain/layout/bed';
import type { PatternPoint } from '@/domain/layout/patternGeometry';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { FULL_PERCENT } from '@/shared/units/percent';

const marks = {
  available: { style: 'border-stone-500 bg-white dark:bg-stone-950', mark: '○', label: 'timeline.positionsAvailable' },
  selected: { style: 'border-green-800 bg-green-700 text-white', mark: '✓', label: 'timeline.positionsSelected' },
  scheduled: { style: 'border-sky-800 bg-sky-700 text-white', mark: '◷', label: 'timeline.positionsScheduled' },
  assigned: {
    style: 'border-sky-700 bg-sky-100 text-sky-900 dark:border-sky-400',
    mark: '◐',
    label: 'timeline.positionsAssigned',
  },
  planted: { style: 'border-amber-900 bg-amber-800 text-white', mark: '●', label: 'timeline.positionsPlanted' },
  other: {
    style: 'border-stone-300 bg-stone-200 dark:border-stone-700 dark:bg-stone-800',
    mark: '·',
    label: 'timeline.positionsOther',
  },
} as const;

const PAGE_SIZE = 180;

function axisSize(coordinates: readonly number[], length: number, minimum: number) {
  const distinct = [...new Set(coordinates)].sort((a, b) => a - b);
  const gap = distinct
    .slice(1)
    .reduce((closest, coordinate, index) => Math.min(closest, coordinate - distinct[index]), length);
  return Math.max(minimum, Math.ceil((33 * length) / gap + 32));
}

export function TransplantPositionPicker({
  layout,
  selected,
  selectable = [],
  scheduled = [],
  assigned = [],
  planted = [],
  onChange,
  recording = false,
  heading,
}: {
  layout: {
    area: BedBounds;
    points: readonly Pick<PatternPoint, 'positionId' | 'plant' | 'xCm' | 'yCm' | 'rowIndex'>[];
  };
  selected: readonly string[];
  selectable?: readonly string[];
  scheduled?: readonly string[];
  assigned?: readonly string[];
  planted?: readonly string[];
  onChange?: (positions: readonly string[]) => void;
  recording?: boolean;
  heading?: string;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [page, setPage] = useState(0);
  const [anchor, setAnchor] = useState<{ id: string; selecting: boolean }>();
  const pages = Math.ceil(layout.points.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(0, pages - 1));
  const points = layout.points.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const selection = new Set(selected);
  const editable = new Set(selectable);
  const reservations = new Set(scheduled);
  const otherBatches = new Set(assigned);
  const confirmed = new Set(planted);
  const width = axisSize(
    points.map((point) => point.xCm),
    layout.area.widthCm,
    220,
  );
  const height = axisSize(
    points.map((point) => point.yCm),
    layout.area.lengthCm,
    100,
  );
  const legend = [
    'selected',
    ...(onChange ? (['available'] as const) : []),
    ...(scheduled.length ? (['scheduled'] as const) : []),
    ...(assigned.length ? (['assigned'] as const) : []),
    ...(planted.length ? (['planted'] as const) : []),
  ] as const;
  const label = heading ?? t(recording ? 'timeline.actualPositions' : 'timeline.transplantPositions');

  function selectPosition(id: string, extend: boolean) {
    if (extend && anchor && editable.has(anchor.id)) {
      const start = layout.points.findIndex((point) => point.positionId === anchor.id);
      const end = layout.points.findIndex((point) => point.positionId === id);
      if (start >= 0 && end >= 0) {
        const next = new Set(selected);
        for (const point of layout.points.slice(Math.min(start, end), Math.max(start, end) + 1)) {
          if (!editable.has(point.positionId)) continue;
          if (anchor.selecting) next.add(point.positionId);
          else next.delete(point.positionId);
        }
        onChange?.([...next]);
        return;
      }
    }
    const selecting = !selection.has(id);
    setAnchor({ id, selecting });
    onChange?.(selecting ? [...selected, id] : selected.filter((value) => value !== id));
  }

  return (
    <section aria-label={label} className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="font-semibold">{label}</h5>
        <span role={onChange ? 'status' : undefined}>
          {t(recording ? 'timeline.actualPositionCount' : 'timeline.selectedPositionCount', { count: selected.length })}
        </span>
      </div>
      <div
        role="group"
        aria-label={label}
        className="max-h-72 overflow-auto rounded-lg border border-stone-300 bg-stone-100 dark:border-stone-700 dark:bg-stone-900"
      >
        <div className="relative min-w-full" style={{ width, height }}>
          <div className="absolute inset-4">
            {points.map((point) => {
              const id = point.positionId;
              const canSelect = !!onChange && editable.has(id);
              const state = confirmed.has(id)
                ? 'planted'
                : reservations.has(id)
                  ? 'scheduled'
                  : otherBatches.has(id)
                    ? 'assigned'
                    : selection.has(id)
                      ? 'selected'
                      : canSelect
                        ? 'available'
                        : 'other';
              const mark = marks[state];
              const position = (point.rowIndex + 1).toString();
              const plant = display.plant(point.plant);
              const name = t('timeline.positionLabel', {
                plant,
                row: position,
                x: point.xCm - layout.area.xCm,
                y: point.yCm - layout.area.yCm,
              });
              const style = {
                left: `${(FULL_PERCENT * (point.xCm - layout.area.xCm)) / layout.area.widthCm}%`,
                top: `${(FULL_PERCENT * (point.yCm - layout.area.yCm)) / layout.area.lengthCm}%`,
              };
              const className = `absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border ${mark.style}`;
              return canSelect ? (
                <button
                  type="button"
                  key={id}
                  aria-label={name}
                  title={name}
                  aria-pressed={selection.has(id)}
                  className={`${className} cursor-pointer focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700`}
                  style={style}
                  onClick={(event) => selectPosition(id, event.shiftKey)}
                >
                  {mark.mark}
                </button>
              ) : (
                <span
                  key={id}
                  title={`${name} · ${t(mark.label)}`}
                  style={style}
                  className={className}
                  aria-hidden="true"
                >
                  {mark.mark}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {legend.map((state) => (
          <li key={state}>
            <span aria-hidden="true">{marks[state].mark} </span>
            {t(marks[state].label)}
          </li>
        ))}
      </ul>
      {onChange && selectable.length > 1 && (
        <p className="text-xs text-stone-600 dark:text-stone-300">{t('timeline.positionRangeHelp')}</p>
      )}
      {(onChange || pages > 1) && (
        <div className="flex flex-wrap items-center gap-2">
          {onChange && (
            <>
              <Button
                type="button"
                variant="secondary"
                width="auto"
                onClick={() => {
                  setAnchor(undefined);
                  onChange(selectable);
                }}
              >
                {t('timeline.selectAllPositions')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                width="auto"
                onClick={() => {
                  setAnchor(undefined);
                  onChange([]);
                }}
              >
                {t('timeline.clearPositions')}
              </Button>
            </>
          )}
          {pages > 1 && (
            <>
              <Button
                type="button"
                variant="secondary"
                width="auto"
                disabled={!currentPage}
                onClick={() => setPage(currentPage - 1)}
              >
                {t('timeline.previousPositions')}
              </Button>
              <span>{t('timeline.positionPage', { page: currentPage + 1, total: pages })}</span>
              <Button
                type="button"
                variant="secondary"
                width="auto"
                disabled={currentPage + 1 === pages}
                onClick={() => setPage(currentPage + 1)}
              >
                {t('timeline.nextPositions')}
              </Button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
