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
import { amendmentSurface } from '@/features/planning/utils/amendmentSurface';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Select } from '@/shared/ui/Select';
import { GRAMS_PER_KG } from '@/shared/units/mass';

type WeightUnit = 'g' | 'kg';

const field =
  'mt-1 block min-h-11 w-full rounded-lg border border-stone-300 bg-white p-2 dark:border-stone-700 dark:bg-stone-900';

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
  const [override, setOverride] = useState<string>();
  const [unit, setUnit] = useState<WeightUnit>('g');
  const [invalid, setInvalid] = useState(false);
  const [added, setAdded] = useState(false);
  const category = advice?.category ?? categories.find((category) => category.id === categoryId);
  const target = advice?.target ?? targets.find((target) => (target.areaId ?? '') === areaId) ?? targets[0];
  const rate = amendmentRate(category);
  const grams = target && estimatedAmendmentGrams(rate, target.bounds);
  const unitFactor = unit === 'kg' ? GRAMS_PER_KG : 1;
  const amount = override ?? (grams === undefined ? '' : String(Number((grams / unitFactor).toPrecision(8))));
  const kind = category && amendmentKind(category);
  const material = kind && rate === amendmentStarterRates[kind] ? t(amendmentReferenceLabels[kind]) : undefined;
  const applied = !!advice && items.some((item) => item.id === advice.id);
  const hasSpace = amendmentTodoAvailable(items, advice?.id);

  function resetAmount() {
    setOverride(undefined);
    setInvalid(false);
    setAdded(false);
  }

  function add() {
    if (!category || !target || !hasSpace) return;
    if (!validAmount(Number(amount) * unitFactor)) {
      setInvalid(true);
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
    setAdded(true);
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
                resetAmount();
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
                resetAmount();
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
              className={field}
              maxLength={MAX_NAME_LENGTH}
              value={productName}
              onKeyDown={addOnEnter}
              onChange={(event) => {
                setProductName(event.target.value);
                setAdded(false);
              }}
            />
          </label>
        </div>
      )}
      {category && target && (
        <>
          {rate !== undefined && (
            <p>
              {t('amendment.estimate', {
                rate: formatAmount(rate, 'g', locale),
                area: amendmentSurface(target, locale),
              })}
            </p>
          )}
          {material && <p>{t('amendment.reference', { material })}</p>}
          <p>{t('amendment.reviewAmount')}</p>
          <div className="grid grid-cols-2 gap-2">
            <label>
              {t('amendment.total')}
              <input
                className={field}
                type="number"
                step="any"
                min={0}
                value={amount}
                aria-invalid={invalid || undefined}
                onKeyDown={addOnEnter}
                onChange={(event) => {
                  setOverride(event.target.value);
                  setInvalid(false);
                  setAdded(false);
                }}
              />
            </label>
            <label>
              {t('ground.unit')}
              <Select
                className="mt-1 w-full"
                value={unit}
                onChange={(event) => {
                  setUnit(event.target.value as WeightUnit);
                  setInvalid(false);
                  setAdded(false);
                }}
              >
                <option>g</option>
                <option>kg</option>
              </Select>
            </label>
          </div>
        </>
      )}
      {invalid && <p role="alert">{t('amendment.invalidAmount')}</p>}
      {!hasSpace && <p>{t('work.itemLimit')}</p>}
      <Button type="button" width="auto" variant="secondary" disabled={!category || !target || !hasSpace} onClick={add}>
        {t(advice ? (hasAmendmentAdvice(items) ? 'amendment.replace' : 'amendment.apply') : 'amendment.add')}
      </Button>
      {!advice && added && <p role="status">{t('amendment.added')}</p>}
    </div>
  );
}
