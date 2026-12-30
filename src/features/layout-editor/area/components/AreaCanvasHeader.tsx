import type { AreaMeasurement } from '@/domain/layout/areaMeasurements';
import type { PatternRowArea, PlanArea } from '@/domain/layout/areaPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { AreaCanvasInfo } from '@/features/layout-editor/planting/components/AreaCanvasInfo';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { wheelZoomKey } from '@/shared/keyboard/editorShortcutKeys';
import { formatSize } from '@/shared/units/length';

import type { AreaCanvasSelection } from './AreaPlanCanvas';

type Props = {
  row: PatternRowArea | undefined;
  index: number;
  measurements: readonly AreaMeasurement[];
  selected: PlanArea | undefined;
  /** The areas chosen together, while they are, and what for. */
  chosen: Pick<AreaCanvasSelection, 'chosenIds' | 'chosenTitle' | 'chosenText'>;
};

export function AreaCanvasHeader({ row, index, measurements, selected, chosen }: Props) {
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
  let title = t('editor.selectArea');
  let text = help;
  if (selected) {
    title = display.area(selected, t);
    text = areaText(selected, { t, locale });
  } else if (chosen.chosenIds) {
    title = chosen.chosenTitle ?? title;
    text = chosen.chosenText ?? t('editor.chooseAreas', { count: chosen.chosenIds.length });
  }
  return (
    <div className="flex min-h-12 shrink-0 flex-col justify-center border-b border-stone-200 bg-white px-4 text-sm dark:border-stone-800 dark:bg-stone-900">
      <p className="truncate font-medium">{title}</p>
      <p className={`text-xs text-stone-600 dark:text-stone-400 ${selected ? 'h-4 truncate' : ''}`}>{text}</p>
    </div>
  );
}

const areaText = (area: PlanArea, { t, locale }: { t: Translator; locale: string }): string =>
  `${formatSize(area, locale)} · ${area.kind === 'broadcast' ? t('editor.broadcast') : t('editor.unplanted')}${area.purpose === 'green_manure' ? ` · ${t('editor.greenManure')}` : ''}`;
