import type { RectCm } from '@/domain/layout/geometry';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { placeInDrawing } from '@/features/planning/utils/pickerDrawing';
import type { PickerDrawing, PickerPoint } from '@/features/planning/utils/pickerDrawing';
import { positionMarks } from '@/features/planning/utils/positionMarks';
import type { PositionState } from '@/features/planning/utils/positionMarks';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatLength } from '@/shared/units/length';
import { FULL_PERCENT } from '@/shared/units/percent';

// The focus is drawn on the circle, as the spot around it is only there for the finger.
const focusRing =
  'group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-green-700 dark:group-focus-visible:outline-green-400';

type Props = {
  point: PickerPoint;
  area: RectCm;
  drawing: PickerDrawing;
  state: PositionState;
  /** Whether the Tab key stops at this plant; the arrows go to the others. */
  tabStop: boolean;
  onFocusPlant: (id: string) => void;
  /** Set when the position can be picked; `extend` is a Shift press. */
  onPick?: (id: string, extend: boolean) => void;
};

/** A position mark in its spot: a toggle button when it can be picked, otherwise a picture with its name. */
export function PositionPoint({ point, area, drawing, state, tabStop, onFocusPlant, onPick }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const id = point.positionId;
  const mark = positionMarks[state];
  const name = t('planning.positionLabel', {
    crop: display.crop(point.crop),
    row: (point.rowIndex + 1).toString(),
    x: formatLength(point.xCm - area.xCm, locale),
    y: formatLength(point.yCm - area.yCm, locale),
  });
  const named = `${name} · ${t(mark.label)}`;
  const place = placeInDrawing(point, drawing);
  const style = { left: `${FULL_PERCENT * place.left}%`, top: `${FULL_PERCENT * place.top}%` };
  const spot = 'group absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center';
  const circle = (
    <span className={`grid size-8 place-items-center rounded-full border ${mark.style} ${onPick ? focusRing : ''}`}>
      {mark.mark}
    </span>
  );
  if (!onPick)
    return (
      <span role="img" aria-label={named} title={named} style={style} className={spot}>
        {circle}
      </span>
    );
  return (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={state === 'selected'}
      tabIndex={tabStop ? 0 : -1}
      data-position={id}
      className={`${spot} cursor-pointer outline-none focus-visible:z-10`}
      style={style}
      onFocus={() => onFocusPlant(id)}
      onClick={(event) => onPick(id, event.shiftKey)}
    >
      {circle}
    </button>
  );
}
