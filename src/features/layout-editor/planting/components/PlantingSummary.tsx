import type { CompanionPair } from '@/domain/advice/bedCompanions';
import { areaClearances } from '@/domain/layout/areaMeasurements';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { AreaPlan } from '@/domain/layout/areaPlan';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { SizeCm } from '@/domain/layout/garden';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import { clearanceSideNames, clearanceSides } from '@/domain/layout/plantClearances';
import type { ClearanceSide } from '@/domain/layout/plantClearances';
import { patternComponents, plantedPatternComponents } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useCropColor } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { keyedByText } from '@/shared/ui/listKeys';
import { formatArea } from '@/shared/units/area';
import { formatLength, formatSize } from '@/shared/units/length';

export function PlantingSummary({
  plan,
  preview,
  advice,
  bed,
}: {
  plan: AreaPlan;
  preview: PlanPreview;
  advice: readonly CompanionPair[];
  bed: SizeCm;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const cropColor = useCropColor();
  const rows = rowAreas(plan);
  // Clearances are measured on the planned layout, laid out once for every area.
  const planned = previewPlan(plan, bed, { planned: true });
  const clearanceText = (values: Partial<Record<ClearanceSide, number>>) =>
    clearanceSides
      .map((side) => {
        const clearanceCm = values[side];
        return `${t(clearanceSideNames[side])} ${clearanceCm === undefined ? '—' : formatLength(clearanceCm, locale)}`;
      })
      .join(' · ');
  // A pair's crop: the one it names, else the first of its area's pattern.
  const pairCrop = (named: CropSnapshot | undefined, areaId: string) => {
    const area = rows.find((row) => row.id === areaId);
    const crop = named ?? (area && patternComponents(area.pattern)[0].crop);
    return crop ? display.crop(crop) : '';
  };
  return (
    <div className="space-y-3 text-sm">
      <p role="status" className="font-semibold">
        {t('editor.plants', { count: preview.points.length })} ·{' '}
        {t('editor.rows', { count: [...preview.areas.values()].reduce((sum, area) => sum + area.rows, 0) })}
      </p>
      <ul className="space-y-1">
        {rows.map((area, index) => (
          <li key={area.id} className="flex items-start gap-2">
            {area.pattern.kind === 'single' && (
              <span
                aria-hidden="true"
                className="mt-1 h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: cropColor(area.pattern.crop) }}
              />
            )}
            <span className="min-w-0 break-words">
              {t('editor.areaNumber', { number: index + 1 })}:{' '}
              {plantedPatternComponents(area.pattern, area.occupiedPlantPositions)
                .map((entry) => display.planting(entry.crop))
                .join(' → ')}{' '}
              ·{' '}
              {t('editor.areaPlantCount', {
                plants: preview.areas.get(area.id)?.plants ?? 0,
                rows: preview.areas.get(area.id)?.rows ?? 0,
              })}
              {area.pattern.kind !== 'single' && (
                <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {(preview.areas.get(area.id)?.components ?? []).map((component) => (
                    <span key={component.componentId} className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: cropColor(component.crop) }}
                      />
                      {display.planting(component.crop)}: {component.plants}
                    </span>
                  ))}
                </span>
              )}
              <span className={`block text-xs ${mutedText}`}>
                {formatSize(area, locale)} · {formatArea(area.widthCm * area.lengthCm, locale)}
              </span>
              <span className={`block text-xs ${mutedText}`}>
                {t('editor.actualClearances', {
                  values: clearanceText(areaClearances(area, planned)),
                })}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {keyedByText(
        advice.filter((item) => item.relationship !== 'unknown'),
        (item) => JSON.stringify([item.firstAreaId, item.secondAreaId, item.firstCrop, item.secondCrop]),
      ).map(({ key, item }) => {
        return (
          <p
            key={key}
            className={
              item.relationship === 'caution'
                ? 'text-amber-800 dark:text-amber-400'
                : 'text-green-800 dark:text-green-400'
            }
          >
            {item.relationship === 'caution' ? t('editor.caution') : t('editor.companion')}:{' '}
            {pairCrop(item.firstCrop, item.firstAreaId)} + {pairCrop(item.secondCrop, item.secondAreaId)}.
            {item.notes && ` ${item.notes}`}
          </p>
        );
      })}
      {advice.some((item) => item.relationship === 'unknown') && <Hint>{t('editor.unknownCompanions')}</Hint>}
    </div>
  );
}
