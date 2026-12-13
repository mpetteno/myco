import { useI18n } from '../../shared/i18n/I18nProvider';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import type { AreaMeasurement } from './areaMeasurements';
import type { PlantingArea } from './plantingPlan';

export function AreaCanvasInfo({
  area,
  index,
  measurements,
  label,
}: {
  area?: PlantingArea;
  index: number;
  measurements: AreaMeasurement[];
  label?: string;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const name = label ?? (area ? display.plant(area.plant) : undefined);
  const tight = measurements.filter((item) => item.kind !== 'border' && item.warning);
  return (
    <header className="flex h-12 shrink-0 flex-col justify-center border-b border-stone-200 bg-white px-4 text-sm dark:border-stone-800 dark:bg-stone-900">
      <div className="flex min-w-0 items-center gap-3">
        <p
          className="min-w-0 flex-1 truncate"
          title={area ? `${t('editor.areaNumber', { number: index + 1 })}: ${name}` : undefined}
        >
          {area ? `${t('editor.areaNumber', { number: index + 1 })} · ${name}` : t('editor.selectAreaMeasurements')}
        </p>
        {area && (
          <p className="shrink-0 text-xs text-stone-600 dark:text-stone-400">
            {area.widthCm} × {area.lengthCm} cm
          </p>
        )}
      </div>
      <p
        className={`h-4 truncate text-xs ${tight.length ? 'text-red-700 dark:text-red-400' : 'text-stone-600 dark:text-stone-400'}`}
      >
        {tight.length && area
          ? area.pattern
            ? t('editor.mixedTight')
            : t('editor.singleTight', { recommended: area.plant.rowSpacingCm ?? '—' })
          : ''}
      </p>
    </header>
  );
}
