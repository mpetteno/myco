import type { MulchLayerEstimate } from '@/domain/layout/mulchEstimate';
import { catalogueLayerUpdate } from '@/domain/layout/mulchPlan';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import { mulchLayerProblems } from '@/domain/layout/planFieldProblems';
import type { MulchOffer } from '@/features/layout-editor/area/hooks/useMulchOffer';
import { changeListItem, itemAfterRemoval } from '@/features/layout-editor/area/utils/listItemFocus';
import type { ItemMove } from '@/features/layout-editor/area/utils/listItemFocus';
import type { MulchLayerActions } from '@/features/layout-editor/area/utils/mulchLayerActions';
import { messageText } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';

import { MulchAmount } from './MulchAmount';
import { MulchMaterialFields } from './MulchMaterialFields';

type Props = {
  layers: readonly MulchLayer[];
  /** Which layer, counted from the bottom. */
  index: number;
  offer: MulchOffer;
  actions: MulchLayerActions;
  /** How much of its material is needed, where that can be said. */
  amount: MulchLayerEstimate | null | undefined;
};

/** One mulch layer: its material, its measurements, what it needs, and its place among the others. */
export function MulchLayerFields({ layers, index, offer, actions, amount }: Props) {
  const { t } = useI18n();
  const layer = layers[index];
  const canAdoptSettings = !!catalogueLayerUpdate(layer, offer.available.get(layer.material.id));
  const problems = mulchLayerProblems(layer);
  const reason = (field: 'mulchDepth' | 'mulchWeight') => {
    const problem = problems.find((item) => item.field === field);
    return problem && messageText(t, problem.error);
  };
  // Lower is earlier in the list, which starts from the bottom.
  const move = (pressed: HTMLElement, action: ItemMove) =>
    changeListItem(pressed, () => actions.reorderLayer(layer.id, action === 'earlier' ? -1 : 1), {
      item: layer.id,
      action,
    });
  return (
    <li data-list-item={layer.id} className={fieldGroup}>
      <MulchMaterialFields
        label={t(index === layers.length - 1 ? 'editor.topLayer' : 'editor.layer', { number: index + 1 })}
        layer={layer}
        offer={offer}
        depthError={reason('mulchDepth')}
        weightError={reason('mulchWeight')}
        onMaterial={(id) => actions.chooseMaterial(layer.id, id)}
        onMeasure={(field, value) => actions.setLayerMeasurement(layer.id, field, value)}
      />
      {canAdoptSettings && (
        <Button variant="secondary" onClick={() => actions.adoptCatalogueSettings(layer.id)}>
          {t('mulch.useCatalogueSettings')}
        </Button>
      )}
      {amount && !problems.length && <MulchAmount estimate={amount} />}
      <div className="grid grid-cols-3 gap-2">
        <Button
          variant="secondary"
          disabled={index === 0}
          aria-label={t('editor.moveLayerDown', { number: index + 1 })}
          data-item-action="earlier"
          onClick={(event) => move(event.currentTarget, 'earlier')}
        >
          {t('editor.lower')}
        </Button>
        <Button
          variant="secondary"
          disabled={index === layers.length - 1}
          aria-label={t('editor.moveLayerUp', { number: index + 1 })}
          data-item-action="later"
          onClick={(event) => move(event.currentTarget, 'later')}
        >
          {t('editor.higher')}
        </Button>
        <Button
          variant="danger"
          aria-label={t('editor.removeLayer', { number: index + 1 })}
          data-item-action="remove"
          onClick={(event) =>
            changeListItem(event.currentTarget, () => actions.removeLayer(layer.id), {
              item: itemAfterRemoval(layers, index),
              action: 'remove',
            })
          }
        >
          {t('editor.remove')}
        </Button>
      </div>
    </li>
  );
}
