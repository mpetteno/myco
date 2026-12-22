import { useMemo } from 'react';

import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import {
  amendmentAdvice,
  amendmentHistory,
  amendmentKind,
  amendmentTargets,
  priorAmendmentCrops,
} from '@/domain/activities/preparationAmendments';
import type { AmendmentScope, AmendmentTarget } from '@/domain/activities/preparationAmendments';
import type { WorkItem } from '@/domain/activities/taskWork';
import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import type { CropIdentity } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { ProductCatalogueState } from '@/features/catalogue/products/hooks/useGroundCatalogue';
import type { AmendmentHistoryState } from '@/features/planning/hooks/useAmendmentHistory';
import type { PlanningReferences } from '@/features/planning/hooks/usePlanningReferences';
import { amendmentSurface } from '@/features/planning/utils/amendmentSurface';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { detailCard } from '@/shared/ui/classNames';

import { AmendmentEntry } from './AmendmentEntry';

type Props = {
  scope: AmendmentScope;
  transplants: readonly Suggestion[];
  through: string;
  catalogue: ProductCatalogueState;
  reference: PlanningReferences;
  history: AmendmentHistoryState;
  items: readonly WorkItem[];
  onChange: (items: readonly WorkItem[]) => void;
};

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
  // Kept by hand: it reads every record of the garden.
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
  const names = (plants: readonly CropIdentity[]) => [...new Set(plants.map(display.plant))].join(', ');
  const prior = advice ? names(priorAmendmentCrops(recorded, advice.target)) : '';
  const references = reference.references;
  const plantingHole = references
    ? names(
        targets.flatMap((target) =>
          target.crops
            .filter(
              ({ crop: plant, transplant }) =>
                transplant && effectiveGuidance(references, plant.id, plant.cultivarId).feed_in_planting_hole === true,
            )
            .map(({ crop: plant }) => plant),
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
                  area: amendmentSurface(advice.target, locale),
                })}
              </p>
              <p>
                {t(advice.explicit ? 'amendment.cropCategory' : 'amendment.organicFeed', {
                  crops: names(advice.target.crops.map(({ crop: plant }) => plant)),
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
