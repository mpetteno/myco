import { useI18n } from '../../shared/i18n/I18nProvider';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import type { MulchArea } from './mulchPlan';
import type { MulchLayerPreview } from './mulchRendering';
import { visibleMulchLayer } from './mulchRendering';

export function MulchCanvasInfo({ area, preview }: { area?: MulchArea; preview: MulchLayerPreview }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const layer = area && visibleMulchLayer(area, preview);
  return <header className="flex h-12 shrink-0 flex-col justify-center border-b border-stone-200 bg-white px-4 text-sm dark:border-stone-800 dark:bg-stone-900">
    <div className="flex min-w-0 items-center gap-3">
      <p className="min-w-0 flex-1 truncate">{area?.name ?? t('legacyMulch.selectArea')}</p>
      {area && <p className="shrink-0 text-xs text-stone-600 dark:text-stone-400">{area.widthCm} × {area.lengthCm} cm</p>}
    </div>
    <p className="h-4 truncate text-xs text-stone-600 dark:text-stone-400">{layer ? `${display.material(layer.material)} · ${preview?.areaId === area?.id ? t('legacyMulch.layerPreview') : t('legacyMulch.topLayer')} · ${t('legacyMulch.clearance')}` : t('legacyMulch.start')}</p>
  </header>;
}
