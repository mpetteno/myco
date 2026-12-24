import { useState } from 'react';
import type { KeyboardEvent } from 'react';

import type { WorkItem } from '@/domain/activities/activityWork';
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
import { formatAmount, validAmount, amendmentReferenceLabels } from '@/domain/catalogue/productCatalogue';
import type { ProductCategory } from '@/domain/catalogue/productCatalogue';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useAmendmentAmount } from '@/features/planning/hooks/useAmendmentAmount';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { plainInput } from '@/shared/ui/classNames';
import { Select } from '@/shared/ui/Select';
import { StatusText } from '@/shared/ui/StatusText';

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
  const editedAmount = useAmendmentAmount(grams);
  const { amount, unit, unitFactor, invalid, added } = editedAmount;
  const kind = category && amendmentKind(category);
  const material = kind && rate === amendmentStarterRates[kind] ? t(amendmentReferenceLabels[kind]) : undefined;
  const applied = !!advice && items.some((item) => item.id === advice.id);
  const hasSpace = amendmentTodoAvailable(items, advice?.id);

  function add() {
    if (!category || !target || !hasSpace) return;
    if (!validAmount(Number(amount) * unitFactor)) {
      editedAmount.refuse();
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
    editedAmount.markAdded(true);
  }

  function addOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    add();
  }

  if (applied) return <StatusText>{t('amendment.applied')}</StatusText>;
  return (
    <div className="space-y-2">
      {!advice && (
        <div className="grid gap-2 sm:grid-cols-2">
          <label>
            {t('product.category')}
            <Select
              className="mt-1 w-full"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                editedAmount.reset();
              }}
            >
              <option value="">{t('product.none')}</option>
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
                editedAmount.reset();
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
              className={`mt-1 ${plainInput}`}
              maxLength={MAX_NAME_LENGTH}
              value={productName}
              onKeyDown={addOnEnter}
              onChange={(event) => {
                setProductName(event.target.value);
                editedAmount.markAdded(false);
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
          amount={editedAmount}
          onEnter={addOnEnter}
        />
      )}
      {invalid && <StatusText alert>{t('amendment.invalidAmount')}</StatusText>}
      {!hasSpace && <p>{t('work.itemLimit')}</p>}
      <div className="space-y-2">
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={!category || !target || !hasSpace}
          onClick={add}
        >
          {t(addLabelKey(advice, items))}
        </Button>
        {!advice && <StatusText>{added && t('amendment.added')}</StatusText>}
      </div>
    </div>
  );
}

// Advice is applied, or replaces the advice already in the work list; a free entry is added.
function addLabelKey(advice: AmendmentAdvice | undefined, items: readonly WorkItem[]): TranslationKey {
  if (!advice) return 'amendment.add';
  return hasAmendmentAdvice(items) ? 'amendment.replace' : 'amendment.apply';
}
