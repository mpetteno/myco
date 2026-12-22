import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { availableMaterials, MAX_MULCH_LAYERS } from '@/domain/layout/mulchPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { MulchLayerActions } from '@/features/layout-editor/bed/hooks/useMulchLayers';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dividedSection } from '@/shared/ui/classNames';
import { useScopedId } from '@/shared/ui/FieldScope';

import { MulchLayerFields } from './MulchLayerFields';

type Props = {
  area: PlanArea;
  catalogue: MulchCatalogue | null;
  /** Whether the catalogues are still loading: no layer is added until they are. */
  loading: boolean;
  actions: MulchLayerActions;
};

/** The selected area's mulch layers, bottom to top, with adding one. */
export function AreaMulchLayers({ area, catalogue, loading, actions }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const controlsId = useScopedId('area-mulch-controls');
  const available = availableMaterials(catalogue);
  const materials = [...available.values()]
    .map((type) => ({ id: type.id, name: display.material(type, { captured: false }) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  return (
    <details id={controlsId} aria-label={t('editor.mulchArea')} className={dividedSection}>
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
        {t(area.mulch.length === 1 ? 'editor.mulchLayerOne' : 'editor.mulchLayers', { count: area.mulch.length })}
      </summary>
      <ol className="space-y-3">
        {area.mulch.map((layer, index) => (
          <MulchLayerFields
            key={layer.id}
            area={area}
            layer={layer}
            index={index}
            available={available}
            materials={materials}
            actions={actions}
          />
        ))}
      </ol>
      <Button
        variant="secondary"
        disabled={loading || !available.size || area.mulch.length >= MAX_MULCH_LAYERS}
        onClick={actions.addLayer}
      >
        {t('editor.addMulch')}
      </Button>
    </details>
  );
}
