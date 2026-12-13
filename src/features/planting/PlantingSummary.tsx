import { useContext } from 'react';

import { useDarkMode } from '../../shared/hooks/useDarkMode';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { formatArea } from '../../shared/units/area';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import type { GardenDimensions } from '../garden/garden';
import { actualClearances, getAreaMeasurements } from './areaMeasurements';
import { CropColorContext } from './CropColorContext';
import { mixedCropColor, plantingAreaColors, plantingPlanColors } from './patternColors';
import { areaPlantCounts } from './plantingGeometry';
import type { PlantingPreview } from './plantingGeometry';
import type { BedPlantingPlan, PlantingAdvice } from './plantingPlan';
import { plantedPatternComponents } from './rowPattern';

export function PlantingSummary({
  plan,
  preview,
  advice,
  bed,
  showLegacySpacingWarnings = true,
}: {
  plan: BedPlantingPlan;
  preview: PlantingPreview;
  advice: PlantingAdvice[];
  bed: GardenDimensions;
  showLegacySpacingWarnings?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const dark = useDarkMode(),
    cropColors = plantingPlanColors(plan, useContext(CropColorContext));
  return (
    <div className="space-y-3 text-sm">
      <p role="status" className="font-semibold">
        {t('editor.plants', { count: preview.points.length })} ·{' '}
        {t('editor.rows', { count: preview.counts.reduce((sum, count) => sum + count.rows, 0) })}
      </p>
      <ul className="space-y-1">
        {plan.areas.map((area, index) => (
          <li key={area.id} className="flex items-start gap-2">
            {(!area.pattern || area.pattern.kind === 'single') && (
              <span
                aria-hidden="true"
                className="mt-1 h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: mixedCropColor(plantingAreaColors(area, cropColors).get('single')!, dark) }}
              />
            )}
            <span className="min-w-0 break-words">
              {t('editor.areaNumber', { number: index + 1 })}:{' '}
              {area.pattern
                ? plantedPatternComponents(area.pattern, area.pendingTransplantCropKeys, area.occupiedPlantPositions)
                    .map((entry) => display.plant(entry.plant))
                    .join(' → ')
                : display.plant(area.plant)}{' '}
              ·{' '}
              {t('editor.areaPlantCount', {
                plants: preview.counts[index]?.plants ?? 0,
                rows: preview.counts[index]?.rows ?? 0,
              })}
              {preview.counts[index]?.emptyRows
                ? t('editor.emptyRowCount', { count: preview.counts[index].emptyRows })
                : ''}
              {area.pattern && area.pattern.kind !== 'single' && (
                <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {areaPlantCounts(plan, preview, index).map((component) => (
                    <span key={component.componentId} className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{
                          backgroundColor: mixedCropColor(
                            plantingAreaColors(area, cropColors).get(component.componentId)!,
                            dark,
                          ),
                        }}
                      />
                      {display.plant(component.plant)}: {component.plants}
                    </span>
                  ))}
                </span>
              )}
              <span className="block text-xs text-stone-600 dark:text-stone-400">
                {area.widthCm} × {area.lengthCm} cm · {formatArea(area.widthCm * area.lengthCm, locale)}
              </span>
              <span className="block text-xs text-stone-600 dark:text-stone-400">
                {t('editor.actualClearances', {
                  values: Object.entries(actualClearances(getAreaMeasurements(plan, area, bed), area))
                    .map(
                      ([side, value]) =>
                        `${t(({ top: 'editor.sideTop', right: 'editor.sideRight', bottom: 'editor.sideBottom', left: 'editor.sideLeft' } as const)[side as 'top' | 'right' | 'bottom' | 'left'])} ${value === undefined ? '—' : `${value} cm`}`,
                    )
                    .join(' · '),
                })}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {showLegacySpacingWarnings && preview.counts.some((count) => count.emptyRows) && (
        <p className="text-amber-800 dark:text-amber-400">{t('editor.emptyRowsWarning')}</p>
      )}
      {showLegacySpacingWarnings && !plan.respectAreaSpacing && (
        <p className="text-amber-800 dark:text-amber-400">{t('editor.spacingOverride')}</p>
      )}
      {advice
        .filter((item) => item.relationship !== 'unknown')
        .map((item, index) => {
          const first = plan.areas.find((area) => area.id === item.firstAreaId)!,
            second = plan.areas.find((area) => area.id === item.secondAreaId)!;
          return (
            <p
              key={`${item.firstAreaId}:${item.secondAreaId}:${index}`}
              className={
                item.relationship === 'caution'
                  ? 'text-amber-800 dark:text-amber-400'
                  : 'text-green-800 dark:text-green-400'
              }
            >
              {item.relationship === 'caution' ? t('editor.caution') : t('editor.companion')}:{' '}
              {display.plant(item.firstPlant ?? first.plant)} + {display.plant(item.secondPlant ?? second.plant)}.
              {item.notes && ` ${item.notes}`}
            </p>
          );
        })}
      {advice.some((item) => item.relationship === 'unknown') && (
        <p className="text-xs text-stone-600 dark:text-stone-400">{t('editor.unknownCompanions')}</p>
      )}
    </div>
  );
}
