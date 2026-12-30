import type { AreaMeasurement } from '@/domain/layout/areaMeasurements';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText, dangerText } from '@/shared/ui/classNames';
import { formatSize } from '@/shared/units/length';

export function AreaCanvasInfo({
  area,
  index,
  measurements,
  label,
}: {
  area?: PatternRowArea;
  index: number;
  measurements: readonly AreaMeasurement[];
  label?: string;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const name = label ?? (area ? display.planting(patternComponents(area.pattern)[0].crop) : undefined);
  const tight = measurements.filter((item) => item.kind !== 'border' && item.warning);
  const turns = area?.succession?.turns;
  // Gaps that are too small come first: the plants of an area in turns carry their numbers anyway.
  let note = turns ? t('editor.inTurnsCount', { turns }) : '';
  if (tight.length && area) note = t('editor.tightGaps');
  return (
    <header className="flex h-12 shrink-0 flex-col justify-center border-b border-stone-200 bg-white px-4 text-sm dark:border-stone-800 dark:bg-stone-900">
      <div className="flex min-w-0 items-center gap-3">
        <p
          className="min-w-0 flex-1 truncate"
          title={area ? `${t('editor.areaNumber', { number: index + 1 })}: ${name}` : undefined}
        >
          {area ? `${t('editor.areaNumber', { number: index + 1 })} · ${name}` : t('editor.selectAreaMeasurements')}
        </p>
        {area && <p className="shrink-0 text-xs text-stone-600 dark:text-stone-400">{formatSize(area, locale)}</p>}
      </div>
      <p className={`h-4 truncate text-xs ${tight.length ? dangerText : mutedText}`}>{note}</p>
    </header>
  );
}
