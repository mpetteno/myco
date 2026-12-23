import { useState } from 'react';

import type { RectCm } from '@/domain/layout/geometry';
import { positionMarks, positionState, rangeSelection } from '@/features/planning/utils/positionMarks';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { PositionControls } from './PositionControls';
import { PositionPoint } from './PositionPoint';
import type { PickerPoint } from './PositionPoint';

const POSITIONS_PER_PAGE = 180;

/** Positions other activities already use: scheduled, assigned to another batch, or planted. */
export type TakenPositions = {
  scheduled?: readonly string[];
  assigned?: readonly string[];
  planted?: readonly string[];
};

type Props = {
  layout: { area: RectCm; points: readonly PickerPoint[] };
  selected: readonly string[];
  selectable?: readonly string[];
  taken?: TakenPositions;
  onChange?: (positions: readonly string[]) => void;
  recording?: boolean;
  heading?: string;
};

export function TransplantPositionPicker({
  layout,
  selected,
  selectable = [],
  taken = {},
  onChange,
  recording = false,
  heading,
}: Props) {
  const { t } = useI18n();
  const [page, setPage] = useState(0);
  const [anchor, setAnchor] = useState<{ id: string; selecting: boolean }>();
  const { scheduled = [], assigned = [], planted = [] } = taken;
  const pages = Math.ceil(layout.points.length / POSITIONS_PER_PAGE);
  const currentPage = Math.min(page, Math.max(0, pages - 1));
  const points = layout.points.slice(currentPage * POSITIONS_PER_PAGE, (currentPage + 1) * POSITIONS_PER_PAGE);
  const editable = new Set(selectable);
  const sets = {
    planted: new Set(planted),
    scheduled: new Set(scheduled),
    assigned: new Set(assigned),
    selected: new Set(selected),
  };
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
  const label = heading ?? t(recording ? 'planning.actualPositions' : 'planning.transplantPositions');

  function selectPosition(id: string, extend: boolean) {
    if (extend && anchor && editable.has(anchor.id)) {
      const range = { from: anchor.id, to: id, selecting: anchor.selecting };
      const next = rangeSelection(layout.points, range, { selected, editable });
      if (next) {
        onChange?.(next);
        return;
      }
    }
    const selecting = !sets.selected.has(id);
    setAnchor({ id, selecting });
    onChange?.(selecting ? [...selected, id] : selected.filter((value) => value !== id));
  }

  function replaceSelection(positions: readonly string[]) {
    setAnchor(undefined);
    onChange?.(positions);
  }

  return (
    <section aria-label={label} className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="font-semibold">{label}</h5>
        <span role={onChange ? 'status' : undefined}>
          {t(recording ? 'planning.actualPositionCount' : 'planning.selectedPositionCount', { count: selected.length })}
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
              const canSelect = !!onChange && editable.has(point.positionId);
              return (
                <PositionPoint
                  key={point.positionId}
                  point={point}
                  area={layout.area}
                  state={positionState(point.positionId, sets, canSelect)}
                  pressed={sets.selected.has(point.positionId)}
                  onSelect={canSelect ? selectPosition : undefined}
                />
              );
            })}
          </div>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {legend.map((state) => (
          <li key={state}>
            <span aria-hidden="true">{positionMarks[state].mark} </span>
            {t(positionMarks[state].label)}
          </li>
        ))}
      </ul>
      {onChange && selectable.length > 1 && (
        <p className="text-xs text-stone-600 dark:text-stone-300">{t('planning.positionRangeHelp')}</p>
      )}
      <PositionControls
        editing={onChange && { onSelectAll: () => replaceSelection(selectable), onClear: () => replaceSelection([]) }}
        page={currentPage}
        pages={pages}
        onPage={setPage}
      />
    </section>
  );
}

function axisSize(coordinates: readonly number[], length: number, minimum: number) {
  const distinct = [...new Set(coordinates)].sort((a, b) => a - b);
  const gap = distinct
    .slice(1)
    .reduce((closest, coordinate, index) => Math.min(closest, coordinate - distinct[index]), length);
  return Math.max(minimum, Math.ceil((33 * length) / gap + 32));
}
