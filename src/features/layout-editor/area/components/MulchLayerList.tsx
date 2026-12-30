import type { MulchLayerEstimate } from '@/domain/layout/mulchEstimate';
import { MAX_MULCH_LAYERS } from '@/domain/layout/mulchPlan';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import type { MulchOffer } from '@/features/layout-editor/area/hooks/useMulchOffer';
import type { MulchLayerActions } from '@/features/layout-editor/area/utils/mulchLayerActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { MulchLayerFields } from './MulchLayerFields';

type Props = {
  layers: readonly MulchLayer[];
  offer: MulchOffer;
  /** Whether the catalogues are still loading: no layer is added until they are. */
  loading: boolean;
  actions: MulchLayerActions;
  /** How much of a layer's material is needed, where that can be said. */
  amountOf: (layer: MulchLayer) => MulchLayerEstimate | null | undefined;
};

/** A stack of mulch layers, bottom to top, with adding one. */
export function MulchLayerList({ layers, offer, loading, actions, amountOf }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {layers.map((layer, index) => (
          <MulchLayerFields
            key={layer.id}
            layers={layers}
            index={index}
            offer={offer}
            actions={actions}
            amount={amountOf(layer)}
          />
        ))}
      </ol>
      <Button
        variant="secondary"
        data-add-item
        disabled={loading || !offer.available.size || layers.length >= MAX_MULCH_LAYERS}
        onClick={actions.addLayer}
      >
        {t('editor.addMulch')}
      </Button>
    </div>
  );
}
