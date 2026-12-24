import type { AreaMeasurement } from '@/domain/layout/areaMeasurements';
import type { PatternRowArea, PlanArea } from '@/domain/layout/areaPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { AreaCanvasInfo } from '@/features/layout-editor/planting/components/AreaCanvasInfo';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { wheelZoomKey } from '@/shared/keyboard/editorShortcutKeys';
import { formatSize } from '@/shared/units/length';

type Props = {
  row: PatternRowArea | undefined;
  index: number;
  measurements: readonly AreaMeasurement[];
  selected: PlanArea | undefined;
};

export function AreaCanvasHeader({ row, index, measurements, selected }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const phoneLayout = usePhoneLayout();
  const help = phoneLayout ? t('editor.canvasHelpTouch') : t('editor.canvasHelp', { key: wheelZoomKey() });
  if (row)
    return (
      <AreaCanvasInfo
        area={row}
        index={index}
        measurements={measurements}
        label={selected ? display.area(selected, t) : undefined}
      />
    );
  return (
    <div className="flex min-h-12 shrink-0 flex-col justify-center border-b border-stone-200 bg-white px-4 text-sm dark:border-stone-800 dark:bg-stone-900">
      <p className="truncate font-medium">{selected ? display.area(selected, t) : t('editor.selectArea')}</p>
      <p className={`text-xs text-stone-600 dark:text-stone-400 ${selected ? 'h-4 truncate' : ''}`}>
        {selected
          ? `${formatSize(selected, locale)} · ${selected.kind === 'broadcast' ? t('editor.broadcast') : t('editor.unplanted')}${selected.purpose === 'green_manure' ? ` · ${t('editor.greenManure')}` : ''}`
          : help}
      </p>
    </div>
  );
}
