import type { DraftActivity } from '@/domain/activities/draftActivities';
import { chooseDressing } from '@/domain/activities/dressingPlan';
import { numberedAreas } from '@/domain/activities/preparationAmendments';
import { AmendmentLinesField } from '@/features/calendar/components/AmendmentLinesField';
import { materialName } from '@/features/calendar/utils/amendmentText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { detailCard, faintText } from '@/shared/ui/classNames';
import { StatusText } from '@/shared/ui/StatusText';

import { DressingGroupCard } from './DressingGroupCard';

/** What to feed the ground with before the crops of a row: the advice for each group of areas, and the materials to spread. */
export function BaseDressing({ row }: { row: DraftActivity }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { amendmentScopes, dressings } = usePlannerView();
  const { changeRow } = usePlannerActions();
  const scope = amendmentScopes.get(row.id);
  if (!scope) return null;
  const plan = dressings.plans.get(row.id);
  const areas = numberedAreas(scope.bed).map(({ area, number }) => ({ id: area.id, number }));
  const fertilized = plan?.groups.some(({ options }) =>
    options.some(({ material }) => material?.kind === 'fertilizer'),
  );

  return (
    <section aria-label={t('amendment.title')} className={`@container/dressing ${detailCard}`}>
      <h3 className="font-semibold">{t('amendment.title')}</h3>
      {!plan && !dressings.failed && <StatusText>{t('suggestions.loading')}</StatusText>}
      {dressings.failed && !plan && (
        <div className="space-y-2">
          <p>{t('amendment.loadFailed')}</p>
          <Button type="button" width="auto" variant="secondary" onClick={dressings.retry}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {plan && (
        <>
          {!plan.groups.length && <p>{t('amendment.noCrops')}</p>}
          <div className="grid gap-3 @2xl/dressing:grid-cols-2">
            {plan.groups.map((group) => (
              <DressingGroupCard
                key={group.areas[0].id}
                group={group}
                onChoose={(choice) =>
                  changeRow(row.id, {
                    amendments: chooseDressing(plan, group, choice, (material) => materialName(material, display)),
                  })
                }
              />
            ))}
          </div>
          <div className="space-y-2 border-t border-stone-200 pt-2 dark:border-stone-700">
            <h4 className="font-semibold">{t('amendment.toSpread')}</h4>
            <AmendmentLinesField
              lines={plan.lines}
              areas={areas}
              onChange={(lines) => changeRow(row.id, { amendments: { ...row.amendments, lines } })}
            />
            {plan.edited && (
              <Button
                type="button"
                width="auto"
                variant="secondary"
                onClick={() => changeRow(row.id, { amendments: undefined })}
              >
                {t('amendment.restore')}
              </Button>
            )}
          </div>
          {plan.groups.length > 0 && <p className={faintText}>{t('amendment.reviewAmount')}</p>}
          {plan.groups.length > 0 && !fertilized && <p className={faintText}>{t('amendment.fertilizerHint')}</p>}
        </>
      )}
    </section>
  );
}
