import { useI18n } from '../../shared/i18n/I18nProvider';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { Button } from '../../shared/ui/Button';
import { SelectField } from '../../shared/ui/SelectField';
import { MAX_MULCH_LAYERS } from './mulchPlan';
import type { useMulchDraft } from './useMulchDraft';

export function MulchLayers({ draft }: { draft: ReturnType<typeof useMulchDraft> }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { selected, catalogue } = draft;
  if (!selected) return null;
  return <div className="space-y-3">
    <h3 className="text-sm font-semibold">{t('legacyMulch.bottomToTop')}</h3>
    <ol className="space-y-3">{selected.layers.map((layer, index) => <li key={layer.id} className="space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <SelectField id={`mulch-layer-${layer.id}`} label={t(index === selected.layers.length - 1 ? 'editor.topLayer' : index === 0 ? 'legacyMulch.layerBottom' : 'editor.layer', { number: index + 1 })}
        value={layer.material.id} disabled={draft.loading || !catalogue} onChange={(event) => draft.chooseMaterial(layer.id, event.target.value)}>
        {!catalogue?.types.some((item) => item.id === layer.material.id && item.available !== false) && <option value={layer.material.id}>{t('planting.savedReference', { name: display.material(layer.material) })}</option>}
        {catalogue?.types.filter((item) => item.available !== false).map((item) => <option key={item.id} value={item.id}>{display.material(item, false)}</option>)}
      </SelectField>
      {layer.material.notes && <p className="break-words text-xs text-stone-600 dark:text-stone-400">{display.field('mulch_types', layer.material.id, 'notes', layer.material.notes, layer.material.version)}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled={index === 0} aria-label={t('editor.moveLayerDown', { number: index + 1 })} onClick={() => draft.reorderLayer(layer.id, -1)}>{t('legacyMulch.lower')}</Button>
        <Button variant="secondary" disabled={index === selected.layers.length - 1} aria-label={t('editor.moveLayerUp', { number: index + 1 })} onClick={() => draft.reorderLayer(layer.id, 1)}>{t('legacyMulch.higher')}</Button>
        <Button variant="secondary" aria-pressed={draft.preview?.areaId === selected.id && draft.preview.layerId === layer.id}
          onClick={() => draft.setPreview({ areaId: selected.id, layerId: layer.id })}>{t('legacyMulch.preview', { number: index + 1 })}</Button>
        <Button variant="secondary" disabled={selected.layers.length === 1} aria-label={t('editor.removeLayer', { number: index + 1 })} onClick={() => draft.removeLayer(layer.id)}>{t('catalogue.remove')}</Button>
      </div>
    </li>)}</ol>
    <Button disabled={draft.loading || !catalogue?.types.some((item) => item.available !== false) || selected.layers.length >= MAX_MULCH_LAYERS} onClick={draft.addLayer}>{t('legacyMulch.addLayer')}</Button>
    {draft.preview && <Button variant="secondary" onClick={() => draft.setPreview(null)}>{t('legacyMulch.showTop')}</Button>}
  </div>;
}
