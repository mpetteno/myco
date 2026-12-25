import { useMemo } from 'react';

import type { ActivityProposal } from '@/domain/activities/activityProposals';
import type { WorkItem } from '@/domain/activities/activityWork';
import {
  amendmentAdvice,
  amendmentHistory,
  amendmentKind,
  amendmentTargets,
  priorAmendmentCrops,
} from '@/domain/activities/preparationAmendments';
import type { AmendmentScope, AmendmentTarget } from '@/domain/activities/preparationAmendments';
import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import type { CropIdentity } from '@/domain/layout/cropSnapshot';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { ProductCatalogueState } from '@/features/catalogue/products/hooks/useProductCatalogue';
import type { AmendmentHistoryState } from '@/features/planning/hooks/useAmendmentHistory';
import type { PlanningReferences } from '@/features/planning/hooks/usePlanningReferences';
import { amendmentSurface } from '@/features/planning/utils/amendmentSurface';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { detailCard } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { StatusText } from '@/shared/ui/StatusText';

import { AmendmentEntry } from './AmendmentEntry';

type Props = {
  scope: AmendmentScope;
  transplants: readonly ActivityProposal[];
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
    if (!history.records) return;
    try {
      return amendmentHistory(history.records, through);
    } catch {
      return undefined;
    }
  }, [history.records, through]);
  const categories = catalogue.catalogue?.categories.filter(amendmentKind) ?? [];
  const finding = !!categories.length && (reference.loading || history.loading);
  const advice =
    catalogue.catalogue && !finding
      ? amendmentAdvice(targets, catalogue.catalogue, reference.references, recorded)
      : undefined;
  const names = (crops: readonly CropIdentity[]) => [...new Set(crops.map(display.crop))].join(', ');
  const prior = advice ? names(priorAmendmentCrops(recorded, advice.target)) : '';
  const references = reference.references;
  const plantingHole = references
    ? names(
        targets.flatMap((target) =>
          target.crops
            .filter(
              ({ crop, transplant }) =>
                transplant && effectiveGuidance(references, crop.id, crop.cultivarId).feed_in_planting_hole === true,
            )
            .map(({ crop }) => crop),
        ),
      )
    : '';
  const location = (target: AmendmentTarget) =>
    target.number === undefined
      ? scope.bed.name
      : `${scope.bed.name} · ${t('editor.areaNumber', { number: target.number })}`;

  return (
    <section aria-label={t('amendment.title')} className={detailCard}>
      <h3 className="font-semibold">{t('amendment.title')}</h3>
      {!catalogue.catalogue && catalogue.loading && <StatusText>{t('suggestions.loading')}</StatusText>}
      {catalogue.loadFailed && (
        <div>
          <p>{t('product.unavailable')}</p>
          <Button type="button" width="auto" variant="secondary" onClick={catalogue.retry}>
            {t('suggestions.retry')}
          </Button>
        </div>
      )}
      {categories.length > 0 && (
        <>
          {finding && <StatusText>{t('suggestions.loading')}</StatusText>}
          {(history.loadFailed || (history.records && !recorded)) && (
            <div>
              <p>{t('amendment.historyUnavailable')}</p>
              <Button type="button" width="auto" variant="secondary" onClick={history.retry}>
                {t('suggestions.retry')}
              </Button>
            </div>
          )}
          {reference.loadFailed && (
            <div>
              <p>{t('amendment.cropGuidanceUnavailable')}</p>
              <Button type="button" width="auto" variant="secondary" onClick={reference.retry}>
                {t('suggestions.retry')}
              </Button>
            </div>
          )}
          {advice ? (
            <div className="space-y-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-900">
              <h4 className="font-medium">{t('amendment.suggestion')}</h4>
              <p>
                {t('amendment.suggestedFor', {
                  category: display.productCategory(advice.category),
                  location: location(advice.target),
                  area: amendmentSurface(advice.target, locale),
                })}
              </p>
              <p>
                {t(advice.explicit ? 'amendment.cropCategory' : 'amendment.organicFeed', {
                  crops: names(advice.target.crops.map(({ crop }) => crop)),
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
          <Disclosure inline title={t('amendment.manual')}>
            <AmendmentEntry
              categories={categories}
              targets={targets}
              location={location}
              items={items}
              onChange={onChange}
            />
          </Disclosure>
        </>
      )}
    </section>
  );
}
