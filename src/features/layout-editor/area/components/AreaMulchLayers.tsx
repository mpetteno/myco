import { useState } from 'react';

import { areaCrops } from '@/domain/advice/groundHistory';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { estimateMulchLayer } from '@/domain/layout/mulchEstimate';
import { areaFieldProblems } from '@/domain/layout/planFieldProblems';
import { useCropMulchLines } from '@/features/catalogue/hooks/useCropMulchLines';
import { useMaterialLooks } from '@/features/catalogue/mulch-materials/hooks/useMaterialLooks';
import { useMulchOffer } from '@/features/layout-editor/area/hooks/useMulchOffer';
import type { MulchLayerActions } from '@/features/layout-editor/area/utils/mulchLayerActions';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { dividedSection } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { useScopedId } from '@/shared/ui/FieldScope';

import { MulchAdviceLines } from './MulchAdviceLines';
import { MulchLayerList } from './MulchLayerList';

type Props = {
  area: PlanArea;
  catalogue: MulchCatalogue | null;
  /** Whether the catalogues are still loading: no layer is added until they are. */
  loading: boolean;
  actions: MulchLayerActions;
};

/** The selected area's mulch layers, bottom to top, with adding one. */
export function AreaMulchLayers({ area, catalogue, loading, actions }: Props) {
  const { t } = useI18n();
  const controlsId = useScopedId('area-mulch-controls');
  const offer = useMulchOffer(catalogue);
  const looks = useMaterialLooks();
  // Whether the crops of the area are mulched at all is read on the line that opens the layers.
  const advice = useCropMulchLines(area.purpose === 'green_manure' ? [] : areaCrops(area), 'whenDifferent');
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
      description={advice.length ? <MulchAdviceLines lines={advice} /> : undefined}
    >
      <MulchLayerList
        layers={area.mulch}
        offer={offer}
        loading={loading}
        actions={actions}
        amountOf={(layer) => estimateMulchLayer(area, layer, looks)}
      />
    </Disclosure>
  );
}
