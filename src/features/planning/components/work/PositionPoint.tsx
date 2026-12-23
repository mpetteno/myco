import type { RectCm } from '@/domain/layout/geometry';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { positionMarks } from '@/features/planning/utils/positionMarks';
import type { PositionState } from '@/features/planning/utils/positionMarks';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatLength } from '@/shared/units/length';
import { FULL_PERCENT } from '@/shared/units/percent';

/** One plant position as the picker shows it. */
export type PickerPoint = Pick<PatternPoint, 'positionId' | 'crop' | 'xCm' | 'yCm' | 'rowIndex'>;

type Props = {
  point: PickerPoint;
  area: RectCm;
  state: PositionState;
  pressed: boolean;
  /** Set when the position can be picked; `extend` is a shift-click. */
  onSelect?: (id: string, extend: boolean) => void;
};

/** A position mark: a toggle button when it can be picked, otherwise a mark with a tooltip. */
export function PositionPoint({ point, area, state, pressed, onSelect }: Props) {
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
  const style = {
    left: `${(FULL_PERCENT * (point.xCm - area.xCm)) / area.widthCm}%`,
    top: `${(FULL_PERCENT * (point.yCm - area.yCm)) / area.lengthCm}%`,
  };
  const className = `absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border ${mark.style}`;
  if (!onSelect)
    return (
      <span title={`${name} · ${t(mark.label)}`} style={style} className={className} aria-hidden="true">
        {mark.mark}
      </span>
    );
  return (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={pressed}
      className={`${className} cursor-pointer focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700`}
      style={style}
      onClick={(event) => onSelect(id, event.shiftKey)}
    >
      {mark.mark}
    </button>
  );
}
