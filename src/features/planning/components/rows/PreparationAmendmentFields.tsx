import { useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';

import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import {
  addAmendmentTodo,
  amendmentAdvice,
  amendmentHistory,
  amendmentKind,
  amendmentRate,
  amendmentStarterRates,
  amendmentTargets,
  amendmentTodoAvailable,
  estimatedAmendmentGrams,
  hasAmendmentAdvice,
  priorAmendmentCrops,
} from '@/domain/activities/preparationAmendments';
import type { AmendmentAdvice, AmendmentScope, AmendmentTarget } from '@/domain/activities/preparationAmendments';
import type { WorkItem } from '@/domain/activities/taskWork';
import { formatAmount, validAmount, amendmentReferenceLabels } from '@/domain/catalogue/productCatalogue';
import type { ProductCategory } from '@/domain/catalogue/productCatalogue';
import { effectiveGuidance } from '@/domain/catalogue/referenceModel';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { loadSuggestionHistory } from '@/features/actual-state/api/historyRepository';
import type { usePlanningReferences } from '@/features/advice/hooks/usePlanningReferences';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { useGroundCatalogue } from '@/features/catalogue/products/api/groundRepository';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { detailCard } from '@/shared/ui/classNames';
import { Select } from '@/shared/ui/SelectField';
import { CM2_PER_M2 } from '@/shared/units/area';
import { GRAMS_PER_KG } from '@/shared/units/mass';

type WeightUnit = 'g' | 'kg';

export function useAmendmentHistory(
  gardenId: string,
  revision: string,
  enabled: boolean,
): { events: readonly GardenEventSnapshot[] | undefined; loading: boolean; error: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; events?: readonly GardenEventSnapshot[] }>();
  const key = JSON.stringify([gardenId, revision, attempt]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const retry = () => setAttempt((value) => value + 1);
    window.addEventListener('focus', retry);
    void loadSuggestionHistory(gardenId).then(
      (events) => {
        if (active) setState({ key, events });
      },
      () => {
        if (active) setState({ key });
      },
    );
    return () => {
      active = false;
      window.removeEventListener('focus', retry);
    };
  }, [enabled, gardenId, key]);
  const current = state?.key === key ? state : undefined;
  return {
    events: current?.events,
    loading: !current,
    error: !!current && !current.events,
    retry: () => setAttempt((value) => value + 1),
  };
}

type Props = {
  scope: AmendmentScope;
  transplants: readonly Suggestion[];
  through: string;
  catalogue: ReturnType<typeof useGroundCatalogue>;
  reference: ReturnType<typeof usePlanningReferences>;
  history: ReturnType<typeof useAmendmentHistory>;
  items: readonly WorkItem[];
  onChange: (items: readonly WorkItem[]) => void;
};

const field =
  'mt-1 block min-h-11 w-full rounded-lg border border-stone-300 bg-white p-2 dark:border-stone-700 dark:bg-stone-900';

const surface = ({ bounds }: AmendmentTarget, locale: string) =>
  `${((bounds.widthCm * bounds.lengthCm) / CM2_PER_M2).toLocaleString(locale, { maximumFractionDigits: 4 })} m²`;

export function PreparationAmendments({
  scope,
  transplants,
  through,
  catalogue,
  reference,
  history,
  items,
  onChange,
}: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const targets = amendmentTargets(scope, transplants);
  const recorded = useMemo(() => {
    if (!history.events) return;
    try {
      return amendmentHistory(history.events, through);
    } catch {
      return undefined;
    }
  }, [history.events, through]);
  const categories = catalogue.data?.categories.filter(amendmentKind) ?? [];
  const finding = !!categories.length && (!reference.loaded || history.loading);
  const advice =
    catalogue.data && !finding ? amendmentAdvice(targets, catalogue.data, reference.references, recorded) : undefined;
  const names = (plants: readonly Parameters<typeof display.plant>[0][]) =>
    [...new Set(plants.map(display.plant))].join(', ');
  const prior = advice ? names(priorAmendmentCrops(recorded, advice.target)) : '';
  const references = reference.references;
  const plantingHole = references
    ? names(
        targets.flatMap((target) =>
          target.crops
            .filter(
              ({ plant, transplant }) =>
                transplant && effectiveGuidance(references, plant.id, plant.cultivarId).feed_in_planting_hole === true,
            )
            .map(({ plant }) => plant),
        ),
      )
    : '';
  const location = (target: AmendmentTarget) =>
    target.number === undefined
      ? scope.bed.name
      : `${scope.bed.name} · ${t('editor.areaNumber', { number: target.number })}`;

  return (
    <section aria-label={t('amendment.title')} className={detailCard}>
      <h4 className="font-semibold">{t('amendment.title')}</h4>
      {!catalogue.data && catalogue.loading && <p role="status">{t('suggestions.loading')}</p>}
      {catalogue.error && (
        <div>
          <p>{t('ground.unavailable')}</p>
          <Button type="button" width="auto" variant="secondary" onClick={catalogue.retry}>
            {t('suggestions.retry')}
          </Button>
        </div>
      )}
      {categories.length > 0 && (
        <>
          {finding && <p role="status">{t('suggestions.loading')}</p>}
          {(history.error || (history.events && !recorded)) && (
            <div>
              <p>{t('amendment.historyUnavailable')}</p>
              <Button type="button" width="auto" variant="secondary" onClick={history.retry}>
                {t('suggestions.retry')}
              </Button>
            </div>
          )}
          {reference.error && (
            <div>
              <p>{t('amendment.cropGuidanceUnavailable')}</p>
              <Button type="button" width="auto" variant="secondary" onClick={reference.retry}>
                {t('suggestions.retry')}
              </Button>
            </div>
          )}
          {advice ? (
            <div className="space-y-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-900">
              <h5 className="font-medium">{t('amendment.suggestion')}</h5>
              <p>
                {t('amendment.suggestedFor', {
                  category: display.productCategory(advice.category),
                  location: location(advice.target),
                  area: surface(advice.target, locale),
                })}
              </p>
              <p>
                {t(advice.explicit ? 'amendment.cropCategory' : 'amendment.organicFeed', {
                  crops: names(advice.target.crops.map(({ plant }) => plant)),
                })}
              </p>
              {prior && <p>{t('amendment.preceding', { crops: prior })}</p>}
              <AmendmentEntry
                key={advice.id}
                advice={advice}
                categories={categories}
                targets={targets}
                location={location}
                items={items}
                onChange={onChange}
              />
            </div>
          ) : (
            !finding && <p>{t('amendment.noSuggestion')}</p>
          )}
          {plantingHole && <p>{t('amendment.plantingHole', { crops: plantingHole })}</p>}
          <details>
            <summary className="min-h-11 cursor-pointer content-center font-medium">{t('amendment.manual')}</summary>
            <AmendmentEntry
              categories={categories}
              targets={targets}
              location={location}
              items={items}
              onChange={onChange}
            />
          </details>
        </>
      )}
    </section>
  );
}

function AmendmentEntry({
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
                area: surface(target, locale),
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
