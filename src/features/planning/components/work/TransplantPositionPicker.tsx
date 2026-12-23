import type { RowDirection } from '@/domain/layout/areaRows';
import type { RectCm } from '@/domain/layout/geometry';
import { usePositionPicking } from '@/features/planning/hooks/usePositionPicking';
import type { RangeStep } from '@/features/planning/hooks/usePositionPicking';
import { pickerDrawing, SPOT_PX } from '@/features/planning/utils/pickerDrawing';
import type { PickerPoint } from '@/features/planning/utils/pickerDrawing';
import { positionMarks, positionState } from '@/features/planning/utils/positionMarks';
import type { PositionState } from '@/features/planning/utils/positionMarks';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText } from '@/shared/ui/classNames';
import { StatusText } from '@/shared/ui/StatusText';

import { PositionControls } from './PositionControls';
import { PositionPoint } from './PositionPoint';

const rangeHelp = {
  first: 'planning.rangeFirst',
  last: 'planning.rangeLast',
} as const satisfies Record<Exclude<RangeStep, undefined>, TranslationKey>;

/** Positions other activities already use: scheduled, assigned to another batch, or planted. */
export type TakenPositions = {
  scheduled?: readonly string[];
  assigned?: readonly string[];
  planted?: readonly string[];
};

type Props = {
  layout: { area: RectCm & { readonly rowDirection: RowDirection }; points: readonly PickerPoint[] };
  selected: readonly string[];
  selectable?: readonly string[];
  taken?: TakenPositions;
  onChange?: (positions: readonly string[]) => void;
  recording?: boolean;
  heading?: string;
};

/** The plants of an area as they stand in its rows, to choose which ones a transplant moves or to see them. */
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
  const { rowDirection } = layout.area;
  const picking = usePositionPicking({ rowDirection, points: layout.points, selected, selectable, onChange });
  const { shown, rangeStep, canPick } = picking;
  const { scheduled = [], assigned = [], planted = [] } = taken;
  const sets = {
    planted: new Set(planted),
    scheduled: new Set(scheduled),
    assigned: new Set(assigned),
    selected: new Set(selected),
  };
  const drawing = pickerDrawing(shown, rowDirection);
  const legend: PositionState[] = [
    'selected',
    ...(onChange ? (['available'] as const) : []),
    ...(scheduled.length ? (['scheduled'] as const) : []),
    ...(assigned.length ? (['assigned'] as const) : []),
    ...(planted.length ? (['planted'] as const) : []),
  ];
  // Plants to choose from are part of a card or a dialog; plants only shown are the subject of their page.
  const Title = onChange ? 'h3' : 'h2';
  const label = heading ?? t(recording ? 'planning.actualPositions' : 'planning.transplantPositions');

  return (
    <section aria-label={label} className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Title className="font-semibold">{label}</Title>
        <span role={onChange ? 'status' : undefined}>
          {t(recording ? 'planning.actualPositionCount' : 'planning.selectedPositionCount', { count: selected.length })}
        </span>
      </div>
      <div
        // A page starts from its first plants.
        key={picking.page}
        role="group"
        aria-label={label}
        className="max-h-96 overflow-auto rounded-lg border border-stone-300 bg-stone-100 dark:border-stone-700 dark:bg-stone-900"
        onKeyDown={picking.onKeyDown}
      >
        <div
          className="relative min-w-full"
          style={{ width: drawing.widthPx + SPOT_PX, height: drawing.heightPx + SPOT_PX }}
        >
          {/* Half a spot on each side, so that the plants at the edges have all of theirs. */}
          <div className="absolute inset-5.5">
            {shown.map((point) => {
              const id = point.positionId;
              const picks = canPick(id);
              return (
                <PositionPoint
                  key={id}
                  point={point}
                  area={layout.area}
                  drawing={drawing}
                  state={positionState(id, sets, picks)}
                  tabStop={id === picking.tabStop}
                  onFocusPlant={picking.onFocusPlant}
                  onPick={picks ? picking.pick : undefined}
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
        <>
          {/* A finger has no Shift key: the button below does the same. */}
          <p className={`text-xs pointer-coarse:hidden ${subduedText}`}>{t('planning.positionRangeHelp')}</p>
          <StatusText>{rangeStep && t(rangeHelp[rangeStep])}</StatusText>
        </>
      )}
      <PositionControls
        editing={
          onChange && {
            onSelectAll: () => picking.replace(selectable),
            onClear: () => picking.replace([]),
            range: selectable.length > 1 ? { on: !!rangeStep, onToggle: picking.toggleRange } : undefined,
          }
        }
        page={picking.page}
        pages={picking.pages}
        onPage={picking.showPage}
      />
    </section>
  );
}
