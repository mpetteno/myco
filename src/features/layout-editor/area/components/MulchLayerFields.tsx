import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import type { PlanArea } from '@/domain/layout/areaPlan';
import {
  mulchEstimateSettings,
  estimateMulchLayer,
  defaultMulchWeightPerUnit,
  formatMulchEstimate,
} from '@/domain/layout/mulchEstimate';
import type { MulchLayerEstimate } from '@/domain/layout/mulchEstimate';
import { catalogueLayerUpdate } from '@/domain/layout/mulchPlan';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useFieldReasons } from '@/features/layout-editor/area/hooks/useFieldReasons';
import { changeListItem, itemAfterRemoval } from '@/features/layout-editor/area/utils/listItemFocus';
import type { MulchLayerActions } from '@/features/layout-editor/bed/hooks/useMulchLayers';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { LiveNumberField } from '@/shared/ui/LiveNumberField';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  area: PlanArea;
  layer: MulchLayer;
  /** The layer's place, counted from the bottom. */
  index: number;
  /** The catalogue's materials by id. */
  available: ReadonlyMap<string, MulchType>;
  /** The materials on offer, by name. */
  materials: readonly { readonly id: string; readonly name: string }[];
  actions: MulchLayerActions;
};

/** One mulch layer of an area: its material, its measurements, what it needs, and its place among the others. */
export function MulchLayerFields({ area, layer, index, available, materials, actions }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const settings = mulchEstimateSettings(layer.material);
  const canAdoptSettings = !!catalogueLayerUpdate(layer, available.get(layer.material.id));
  const estimate = estimateMulchLayer(area, layer);
  const defaultWeight = settings && defaultMulchWeightPerUnit(layer.material, settings.estimateMode);
  const error = useFieldReasons(area);
  const invalid = !!(error('mulchDepth', layer.id) || error('mulchWeight', layer.id));
  // Lower is earlier in the list, which starts from the bottom.
  const move = (pressed: HTMLElement, action: 'earlier' | 'later') =>
    changeListItem(pressed, () => actions.reorderLayer(layer.id, action === 'earlier' ? -1 : 1), {
      item: layer.id,
      action,
    });
  return (
    <li data-list-item={layer.id} className={fieldGroup}>
      <SelectField
        id={`mulch-layer-${layer.id}`}
        label={t(index === area.mulch.length - 1 ? 'editor.topLayer' : 'editor.layer', { number: index + 1 })}
        value={layer.material.id}
        onChange={(event) => actions.chooseMaterial(layer.id, event.target.value)}
      >
        {!available.has(layer.material.id) && (
          <option value={layer.material.id}>
            {t('editor.savedReference', { name: display.material(layer.material) })}
          </option>
        )}
        {materials.map((type) => (
          <option key={type.id} value={type.id}>
            {type.name}
          </option>
        ))}
      </SelectField>
      {settings?.estimateMode === 'bulk' && (
        <>
          <LiveNumberField
            id={`mulch-depth-${layer.id}`}
            label={t('mulch.layerDepth')}
            step="any"
            value={layer.depthCm ?? ''}
            error={error('mulchDepth', layer.id)}
            onChange={(event) => {
              const input = event.currentTarget;
              actions.setLayerMeasurement(layer.id, 'depthCm', input.value === '' ? undefined : input.valueAsNumber);
            }}
          />
          {settings.defaultDepthCm !== undefined && (
            <Hint>{t('mulch.usingDefaultDepth', { depth: settings.defaultDepthCm.toLocaleString(locale) })}</Hint>
          )}
        </>
      )}
      {settings && (
        <LiveNumberField
          id={`mulch-weight-${layer.id}`}
          label={t(settings.estimateMode === 'bulk' ? 'mulch.bulkDensity' : 'mulch.sheetWeight')}
          unit={settings.estimateMode === 'bulk' ? 'kg/m³' : 'kg/m²'}
          step="any"
          value={layer.weightPerUnit ?? ''}
          placeholder={defaultWeight?.toLocaleString(locale, { maximumFractionDigits: 2 })}
          error={error('mulchWeight', layer.id)}
          onChange={(event) => {
            const input = event.currentTarget;
            actions.setLayerMeasurement(
              layer.id,
              'weightPerUnit',
              input.value === '' ? undefined : input.valueAsNumber,
            );
          }}
        />
      )}
      {canAdoptSettings && (
        <Button variant="secondary" onClick={() => actions.adoptCatalogueSettings(layer.id)}>
          {t('mulch.useCatalogueSettings')}
        </Button>
      )}
      {estimate && !invalid && <LayerEstimate estimate={estimate} />}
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
          disabled={index === area.mulch.length - 1}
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
              item: itemAfterRemoval(area.mulch, index),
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

// How much material a layer needs, or what is missing to work it out.
function LayerEstimate({ estimate }: { estimate: MulchLayerEstimate }) {
  const { t, locale } = useI18n();
  return (
    <div aria-live="polite" className="space-y-1 text-sm">
      <p>
        {estimate.quantity === null
          ? t('mulch.depthNeeded')
          : t('mulch.estimate', { quantity: formatMulchEstimate(estimate, locale) })}
      </p>
      {estimate.quantity !== null && estimate.weightKg === null && <Hint>{t('mulch.weightNeeded')}</Hint>}
    </div>
  );
}
