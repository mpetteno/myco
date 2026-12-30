import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { plantGaps } from '@/domain/layout/patternLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { formatLength } from '@/shared/units/length';

type Props = {
  id: string;
  area: PatternRowArea;
  componentId: string;
  /** The distance chosen for the crop. */
  chosenCm: number;
};

/** The distance the plants of a crop really have, when filling the row makes it other than the chosen one. */
export function ActualPlantGap({ id, area, componentId, chosenCm }: Props) {
  const { t, locale } = useI18n();
  const gaps = chosenCm > 0 ? plantGaps(area, componentId) : undefined;
  if (!gaps || (gaps.smallestCm === chosenCm && gaps.widestCm === chosenCm)) return null;
  const { smallestCm, widestCm } = gaps;
  const to = formatLength(widestCm, locale);
  return (
    <Hint id={id}>
      {smallestCm === widestCm
        ? t('editor.actual', { value: to })
        : t('editor.actualRange', { from: formatLength(smallestCm, locale, widestCm), to })}
    </Hint>
  );
}
