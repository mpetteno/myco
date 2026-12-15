import { useState, useRef } from 'react';
import type { FormEvent } from 'react';

import type { GroundCatalogue, PreparationRate, ProductUnit } from '@/domain/catalogue/productCatalogue';
import { validAmount } from '@/domain/catalogue/productCatalogue';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { rateSaveError } from '@/features/catalogue/products/api/groundErrors';
import { removePreparationRate, saveGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

import { RateInput } from './RateInput';

export function PreparationRateForm({
  data,
  cropId,
  cultivarId,
  current,
  onClose,
  onSaved,
}: {
  data: GroundCatalogue;
  cropId: string;
  cultivarId?: string;
  current?: PreparationRate;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [target, setTarget] = useState(initialTarget(current));
  const [amount, setAmount] = useState(String(current?.rate_amount ?? ''));
  const [unit, setUnit] = useState<ProductUnit>(current?.rate_unit ?? 'g');
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const form = useFormLeave({ dirty, pending, submit, discard: onClose });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return save(false);
  }
  async function save(remove: boolean) {
    if (busy.current) return false;
    if (!remove && (!target || !validAmount(Number(amount)))) {
      setError(t('ground.invalid'));
      return false;
    }
    busy.current = true;
    setPending(true);
    setError('');
    try {
      if (remove && current) await removePreparationRate(current);
      else {
        const [kind, id] = target.split(':');
        const values = {
          category_id: kind === 'category' ? id : null,
          product_id: kind === 'product' ? id : null,
          rate_amount: Number(amount),
          rate_unit: unit,
        };
        await saveGroundCatalogue(
          'preparation_rates',
          current ? values : { ...values, plant_type_id: cropId, cultivar_id: cultivarId ?? null },
          current,
        );
      }
      onSaved();
      return true;
    } catch (problem) {
      setError(t(rateSaveError(problem)));
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <Sheet title={t('phase.preparationRates')} onClose={onClose} dismissible={!pending} phone={{ full: true }}>
      <form ref={form} onSubmit={submit} onChange={() => setDirty(true)} className="space-y-4">
        {error && <ErrorText role="alert">{error}</ErrorText>}
        <fieldset disabled={pending} className="space-y-3">
          <SelectField
            id="phase-rate-target"
            label={t('phase.rateTarget')}
            value={target}
            required
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">{t('ground.none')}</option>
            <optgroup label={t('ground.categories')}>
              {data.categories.map((item) => (
                <option key={item.id} value={`category:${item.id}`}>
                  {display.productCategory(item)}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('ground.products')}>
              {data.products
                .filter((item) => !item.archived || item.id === current?.product_id)
                .map((item) => (
                  <option key={item.id} value={`product:${item.id}`}>
                    {display.name('products', item)}
                  </option>
                ))}
            </optgroup>
          </SelectField>
          <RateInput
            amount={amount}
            unit={unit}
            onAmount={setAmount}
            onUnit={setUnit}
            label={t('phase.ratePerArea')}
            required
          />
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {t('catalogue.save')}
          </Button>
          {current && (
            <Button type="button" variant="danger" disabled={pending} onClick={() => void save(true)}>
              {t('catalogue.remove')}
            </Button>
          )}
          <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
            {t('timeline.cancel')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

// The select value of the rate's product or category, written kind:id; empty for a new rate.
function initialTarget(current: PreparationRate | undefined): string {
  if (current?.product_id) return `product:${current.product_id}`;
  if (current?.category_id) return `category:${current.category_id}`;
  return '';
}
