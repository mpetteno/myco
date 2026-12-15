import { useContext } from 'react';

import { areaClearances } from '@/domain/layout/areaMeasurements';
import { plannedLayout, rowAreas } from '@/domain/layout/areaPlan';
import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import { patternComponentColors, plantingPlanColors } from '@/domain/layout/cropColors';
import type { GardenDimensions } from '@/domain/layout/garden';
import { clearanceSideNames, clearanceSides } from '@/domain/layout/plantClearances';
import type { ClearanceSide } from '@/domain/layout/plantClearances';
import { areaPlantCounts, previewPlanting } from '@/domain/layout/plantingGeometry';
import type { PlantingPreview } from '@/domain/layout/plantingGeometry';
import type { PlantingAdvice } from '@/domain/layout/plantingPlan';
import { patternComponents, plantedPatternComponents } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { CropColorContext } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { mixedCropColor } from '@/features/layout-editor/planting/utils/patternColors';
import { useDarkMode } from '@/shared/hooks/useDarkMode';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { keyedByText } from '@/shared/ui/listKeys';
import { formatArea } from '@/shared/units/area';

export function PlantingSummary({
  plan,
  preview,
  advice,
  bed,
}: {
  plan: BedAreaPlan;
  preview: PlantingPreview;
  advice: readonly PlantingAdvice[];
  bed: GardenDimensions;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const dark = useDarkMode(),
    cropColors = plantingPlanColors(plan, useContext(CropColorContext));
  const rows = rowAreas(plan);
  // Clearances are measured on the planned layout, laid out once for every area.
  const layout = previewPlanting(plannedLayout(plan), bed);
  const clearanceText = (values: Partial<Record<ClearanceSide, number>>) =>
    clearanceSides
      .map((side) => `${t(clearanceSideNames[side])} ${values[side] === undefined ? '—' : `${values[side]} cm`}`)
      .join(' · ');
  const firstCrop = (areaId: string) => patternComponents(rows.find((area) => area.id === areaId)!.pattern)[0].plant;
  return (
    <div className="space-y-3 text-sm">
      <p role="status" className="font-semibold">
        {t('editor.plants', { count: preview.points.length })} ·{' '}
        {t('editor.rows', { count: preview.counts.reduce((sum, count) => sum + count.rows, 0) })}
      </p>
      <ul className="space-y-1">
        {rows.map((area, index) => (
          <li key={area.id} className="flex items-start gap-2">
            {area.pattern.kind === 'single' && (
              <span
                aria-hidden="true"
                className="mt-1 h-3 w-3 shrink-0 rounded-full"
                style={{
                  backgroundColor: mixedCropColor(
                    patternComponentColors(area.pattern, cropColors).get('single')!,
                    dark,
                  ),
                }}
              />
            )}
            <span className="min-w-0 break-words">
              {t('editor.areaNumber', { number: index + 1 })}:{' '}
              {plantedPatternComponents(area.pattern, area.pendingTransplantCropKeys, area.occupiedPlantPositions)
                .map((entry) => display.plant(entry.plant))
                .join(' → ')}{' '}
              ·{' '}
              {t('editor.areaPlantCount', {
                plants: preview.counts[index]?.plants ?? 0,
                rows: preview.counts[index]?.rows ?? 0,
              })}
              {area.pattern.kind !== 'single' && (
                <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {areaPlantCounts(area, preview, index).map((component) => (
                    <span key={component.componentId} className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{
                          backgroundColor: mixedCropColor(
                            patternComponentColors(area.pattern, cropColors).get(component.componentId)!,
                            dark,
                          ),
                        }}
                      />
                      {display.plant(component.plant)}: {component.plants}
                    </span>
                  ))}
                </span>
              )}
              <span className={`block text-xs ${mutedText}`}>
                {area.widthCm} × {area.lengthCm} cm · {formatArea(area.widthCm * area.lengthCm, locale)}
              </span>
              <span className={`block text-xs ${mutedText}`}>
                {t('editor.actualClearances', {
                  values: clearanceText(areaClearances(plan, area, bed, layout)),
                })}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {keyedByText(
        advice.filter((item) => item.relationship !== 'unknown'),
        (item) => JSON.stringify([item.firstAreaId, item.secondAreaId, item.firstPlant, item.secondPlant]),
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
            {display.plant(item.firstPlant ?? firstCrop(item.firstAreaId))} +{' '}
            {display.plant(item.secondPlant ?? firstCrop(item.secondAreaId))}.{item.notes && ` ${item.notes}`}
          </p>
        );
      })}
      {advice.some((item) => item.relationship === 'unknown') && <Hint>{t('editor.unknownCompanions')}</Hint>}
    </div>
  );
}
