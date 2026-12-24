import { useState } from 'react';

import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { availableMaterials, MAX_MULCH_LAYERS } from '@/domain/layout/mulchPlan';
import { areaFieldProblems } from '@/domain/layout/planFieldProblems';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { MulchLayerActions } from '@/features/layout-editor/bed/hooks/useMulchLayers';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dividedSection } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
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
  // A layer to correct opens the part it is in; closing it is up to the person.
  const invalid = areaFieldProblems(area).some(({ field }) => field === 'mulchDepth' || field === 'mulchWeight');
  const [open, setOpen] = useState(invalid);
  if (useChanged([invalid]) && invalid) setOpen(true);
  return (
    <Disclosure
      inline
      id={controlsId}
      aria-label={t('editor.mulchArea')}
      className={dividedSection}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      title={t('editor.mulchLayers', { count: area.mulch.length })}
    >
      <div className="space-y-3">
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
          data-add-item
          disabled={loading || !available.size || area.mulch.length >= MAX_MULCH_LAYERS}
          onClick={actions.addLayer}
        >
          {t('editor.addMulch')}
        </Button>
      </div>
    </Disclosure>
  );
}
