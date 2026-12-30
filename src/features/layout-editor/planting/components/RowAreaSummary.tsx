import { areaClearances } from '@/domain/layout/areaMeasurements';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { PlanPreview } from '@/domain/layout/planPreview';
import { clearanceSideNames, clearanceSides } from '@/domain/layout/plantClearances';
import type { ClearanceSide } from '@/domain/layout/plantClearances';
import { spentText } from '@/domain/layout/spentPlants';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText } from '@/shared/ui/classNames';
import { formatLength } from '@/shared/units/length';

import { CropDot } from './CropDot';

type Props = {
  area: PatternRowArea;
  /** The plants of the planned layout, which the clearances are measured on. */
  planned: PlanPreview;
  /** What the preview counts in the area. */
  count: ReturnType<PlanPreview['areas']['get']>;
};

/** The plants and rows of an area, each crop of a mixed one, and its actual clearances. */
export function RowAreaSummary({ area, planned, count }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const clearances = areaClearances(area, planned);
  const length = (side: ClearanceSide) => {
    const clearanceCm = clearances[side];
    return clearanceCm === undefined ? '—' : formatLength(clearanceCm, locale);
  };
  const spent = count && spentText(t, count);
  const same = new Set(clearanceSides.map(length)).size === 1;
  const values = same
    ? t('editor.everySide', { distance: length('top') })
    : clearanceSides.map((side) => `${t(clearanceSideNames[side])} ${length(side)}`).join(' · ');
  return (
    <>
      <p>{t('editor.areaPlantCount', { plants: count?.plants ?? 0, rows: count?.rows ?? 0 })}</p>
      {spent && <p>{spent}</p>}
      {area.succession && <p>{t('editor.inTurnsCount', { turns: area.succession.turns })}</p>}
      {area.pattern.kind !== 'single' && (
        <ul className="space-y-0.5">
          {count?.components.map((component) => (
            <li key={component.componentId} className="flex items-start gap-2">
              <CropDot crop={component.crop} />
              <span className="min-w-0 break-words">
                {display.planting(component.crop)}: {component.plants}
                {spentText(t, component) && ` · ${spentText(t, component)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className={`text-xs ${mutedText}`}>{t('editor.actualClearances', { values })}</p>
    </>
  );
}
