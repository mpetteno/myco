import { useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { Select } from '../../shared/ui/SelectField';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { effectiveGuidance } from '../catalogue-reference/referenceModel';
import type { ReferenceData } from '../catalogue-reference/referenceModel';
import { referenceText } from '../catalogue-reference/referenceText';
import type { PlantSnapshot } from '../planting/plantingPlan';
import { plantSelectionKey } from '../planting/plantingPlan';
import { formatAmount, productUnits } from './groundWork';
import type { ProductUnit } from './groundWork';
import { preferredPreparationCategory, productRates, sharedPreparationRate, uniqueCrops } from './preparation';
import type { PreparationSelection } from './preparation';

type Props = {
  plants: PlantSnapshot[];
  references: ReferenceData | null;
  catalogue: ReturnType<typeof import('./groundRepository').useGroundCatalogue>;
  selection?: PreparationSelection;
  onChange: (selection: PreparationSelection) => void;
};

export function PreparationFields({ plants, references, catalogue, selection, onChange }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [category, setCategory] = useState<string>();
  const product = catalogue.data?.products.find(item => item.id === selection?.productId);
  const preferred = preferredPreparationCategory(uniqueCrops(plants), references);
  const categoryId = category ?? product?.category_id ?? preferred ?? '';
  const products = catalogue.data?.products.filter(item => (!item.archived || item.id === product?.id)
    && (!categoryId || item.category_id === categoryId)) ?? [];
  const rates = productRates(plants, catalogue.data, selection?.productId);
  const common = sharedPreparationRate(rates.map(row => row.dose));
  const input = 'mt-1 block min-h-11 w-full rounded-lg border border-stone-300 bg-white p-2 dark:border-stone-700 dark:bg-stone-900';
  return <div className="space-y-2 text-sm">
    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={!!selection?.tillOnly}
      onChange={event => onChange({ ...selection, tillOnly: event.target.checked })} />{t('phase.tillOnly')}</label>
    {!selection?.tillOnly && <>
      {catalogue.loading && <p role="status">{t('suggestions.loading')}</p>}
      {catalogue.error && <div><p role="status">{t('ground.unavailable')}</p>
        <Button type="button" variant="secondary" onClick={catalogue.retry}>{t('suggestions.retry')}</Button></div>}
      {catalogue.data && <>
        <div className="grid gap-2 sm:grid-cols-2">
          <label>{t('ground.category')}<Select className="mt-1 w-full" value={categoryId} onChange={event => {
            setCategory(event.target.value);
            if (event.target.value && product?.category_id !== event.target.value) onChange({ ...selection, productId: undefined, amount: undefined, unit: undefined });
          }}>
            <option value="">{t('phase.allCategories')}</option>
            {catalogue.data.categories.map(item => <option key={item.id} value={item.id}>{display.productCategory(item)}</option>)}
          </Select></label>
          <label>{t('ground.product')}<Select className="mt-1 w-full" value={selection?.productId ?? ''} required
            onChange={event => onChange({ ...selection, productId: event.target.value, amount: undefined, unit: undefined })}>
            <option value="">{t('ground.none')}</option>
            {products.map(item => <option key={item.id} value={item.id} disabled={item.archived}>{display.name('products', item)}</option>)}
          </Select></label>
        </div>
        {(!product || product.archived) && <p>{t('phase.chooseProduct')}</p>}
        {product && !product.archived && <>
          {product.notes && <p className="whitespace-pre-wrap">{display.field('products', product.id, 'notes', product.notes, product.version)}</p>}
          <ul className="space-y-1">
            {rates.map(({ plant, dose }) => {
              const level = references && effectiveGuidance(references, plant.id, plant.cultivarId).organic_feed_level;
              return <li key={plantSelectionKey(plant)}>{display.plant(plant)} · {dose ? `${formatAmount(dose.amount, dose.unit, locale)}/m²` : t('phase.noDose')}
                {typeof level === 'string' ? ` · ${t('catalogue.label.organic_feed_level')} · ${referenceText(t, level)}` : null}</li>;
            })}
          </ul>
          {!common && <p>{t('phase.needsDose')}</p>}
          {common && selection?.amount === undefined ? <Button type="button" variant="secondary"
            onClick={() => onChange({ ...selection, amount: '', unit: common.unit })}>{t('phase.customDose')}</Button> : <>
            <div className="grid grid-cols-2 gap-2">
              <label>{t('ground.fixed')}<input className={input} type="number" step="any" min={Number.MIN_VALUE} required
                value={selection?.amount ?? ''} onChange={event => onChange({ ...selection, amount: event.target.value })} /></label>
              <label>{t('ground.unit')}<Select className="mt-1 w-full" value={selection?.unit ?? 'g'}
                onChange={event => onChange({ ...selection, amount: selection?.amount ?? '', unit: event.target.value as ProductUnit })}>
                {productUnits.map(unit => <option key={unit}>{unit}</option>)}
              </Select></label>
            </div>
            {common && <Button type="button" variant="secondary" onClick={() => onChange({ ...selection, amount: undefined, unit: undefined })}>{t('phase.useRate')}</Button>}
          </>}
        </>}
      </>}
    </>}
  </div>;
}
