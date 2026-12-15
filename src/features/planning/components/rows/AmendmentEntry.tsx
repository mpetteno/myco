import { useState } from 'react';
import type { KeyboardEvent } from 'react';

import {
  addAmendmentTodo,
  amendmentKind,
  amendmentRate,
  amendmentStarterRates,
  amendmentTodoAvailable,
  estimatedAmendmentGrams,
  hasAmendmentAdvice,
} from '@/domain/activities/preparationAmendments';
import type { AmendmentAdvice, AmendmentTarget } from '@/domain/activities/preparationAmendments';
import type { WorkItem } from '@/domain/activities/taskWork';
import { formatAmount, validAmount, amendmentReferenceLabels } from '@/domain/catalogue/productCatalogue';
import type { ProductCategory } from '@/domain/catalogue/productCatalogue';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useAmendmentAmount } from '@/features/planning/hooks/useAmendmentAmount';
import { amendmentField } from '@/features/planning/utils/amendmentField';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Select } from '@/shared/ui/Select';

import { AmendmentAmountFields } from './AmendmentAmountFields';

export function AmendmentEntry({
  advice,
  categories,
  targets,
  location,
  items,
  onChange,
}: {
  advice?: AmendmentAdvice;
  categories: readonly ProductCategory[];
  targets: readonly AmendmentTarget[];
  location: (target: AmendmentTarget) => string;
  items: readonly WorkItem[];
  onChange: (items: readonly WorkItem[]) => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [categoryId, setCategoryId] = useState('');
  const [areaId, setAreaId] = useState(targets[0]?.areaId ?? '');
  const [productName, setProductName] = useState('');
  const category = advice?.category ?? categories.find((category) => category.id === categoryId);
  const target = advice?.target ?? targets.find((target) => (target.areaId ?? '') === areaId) ?? targets[0];
  const rate = amendmentRate(category);
  const grams = target && estimatedAmendmentGrams(rate, target.bounds);
  const amountState = useAmendmentAmount(grams);
  const { amount, unit, unitFactor, invalid, added } = amountState;
  const kind = category && amendmentKind(category);
  const material = kind && rate === amendmentStarterRates[kind] ? t(amendmentReferenceLabels[kind]) : undefined;
  const applied = !!advice && items.some((item) => item.id === advice.id);
  const hasSpace = amendmentTodoAvailable(items, advice?.id);

  function add() {
    if (!category || !target || !hasSpace) return;
    if (!validAmount(Number(amount) * unitFactor)) {
      amountState.refuse();
      return;
    }
    const name = display.productCategory(category);
    const text = t('amendment.todo', {
      amount: formatAmount(Number(amount), unit, locale),
      material: productName.trim() ? `${productName.trim()} (${name})` : (material ?? name),
      location: location(target),
    });
    onChange(addAmendmentTodo(items, text, advice?.id));
    if (!advice) setProductName('');
    amountState.markAdded(true);
  }

  function addOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    add();
  }

  if (applied) return <p role="status">{t('amendment.applied')}</p>;
  return (
    <div className="space-y-2">
      {!advice && (
        <div className="grid gap-2 sm:grid-cols-2">
          <label>
            {t('ground.category')}
            <Select
              className="mt-1 w-full"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                amountState.reset();
              }}
            >
              <option value="">{t('ground.none')}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {display.productCategory(category)}
                </option>
              ))}
            </Select>
          </label>
          <label>
            {t('amendment.treatmentArea')}
            <Select
              className="mt-1 w-full"
              value={target?.areaId ?? ''}
              onChange={(event) => {
                setAreaId(event.target.value);
                amountState.reset();
              }}
            >
              {targets.map((target) => (
                <option key={target.areaId ?? ''} value={target.areaId ?? ''}>
                  {location(target)}
                </option>
              ))}
            </Select>
          </label>
          <label className="sm:col-span-2">
            {t('amendment.productName')}
            <input
              className={amendmentField}
              maxLength={MAX_NAME_LENGTH}
              value={productName}
              onKeyDown={addOnEnter}
              onChange={(event) => {
                setProductName(event.target.value);
                amountState.markAdded(false);
              }}
            />
          </label>
        </div>
      )}
      {category && target && (
        <AmendmentAmountFields
          target={target}
          rate={rate}
          material={material}
          amount={amountState}
          onEnter={addOnEnter}
        />
      )}
      {invalid && <p role="alert">{t('amendment.invalidAmount')}</p>}
      {!hasSpace && <p>{t('work.itemLimit')}</p>}
      <Button type="button" width="auto" variant="secondary" disabled={!category || !target || !hasSpace} onClick={add}>
        {t(addLabelKey(advice, items))}
      </Button>
      {!advice && added && <p role="status">{t('amendment.added')}</p>}
    </div>
  );
}

// Advice is applied, or replaces the advice already in the work list; a free entry is added.
function addLabelKey(advice: AmendmentAdvice | undefined, items: readonly WorkItem[]): TranslationKey {
  if (!advice) return 'amendment.add';
  return hasAmendmentAdvice(items) ? 'amendment.replace' : 'amendment.apply';
}
