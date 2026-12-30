import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { mulchWarnings } from '@/domain/activities/mulchWork';
import { areaNumberList } from '@/domain/layout/areaOrder';
import { MulchRuleList } from '@/features/catalogue/components/MulchRuleList';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { usePlannerView } from '@/features/planning/hooks/plannerContext';
import { mulchDaysText, mulchWarningText } from '@/features/planning/utils/mulchAdviceText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';
import { keyedByText } from '@/shared/ui/listKeys';

type Props = {
  /** The mulch: a row of the plan, or work on its calendar. */
  activity: ActivityProposal;
  /** The day it is planned for; empty while it has none. */
  day: string;
};

/**
 * What the catalogue advises for the mulch a work of the plan lays: for each crop of its areas
 * the crop's mulch rules and the days these layers are advised, then, in yellow, each way the
 * work goes against them. A warning stops nothing. Nothing is drawn for other work, or when no
 * crop of the areas has a mulch rule. See docs/activities.md, "Advice on mulching".
 */
export function MulchRowAdvice({ activity, day }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { mulchAdviceFor } = usePlannerView();
  const advice = mulchAdviceFor(activity);
  if (!advice) return null;
  const words = { t, locale, display };
  const severalAreas = new Set(advice.crops.flatMap(({ areas }) => areas)).size > 1;
  // A crop is named with its areas where the work has several: two lines can be of one crop.
  const crops = advice.crops.map((entry) => {
    const { crop, areas } = entry;
    const numbers = t('mulch.areaNumbers', { count: areas.length, numbers: areaNumberList(areas, locale) });
    return { entry, title: severalAreas ? `${display.crop(crop)} · ${numbers}` : display.crop(crop) };
  });
  const warnings = mulchWarnings(advice, day).map((warning) => mulchWarningText(warning, words));
  return (
    <section aria-label={t('mulch.advice')} className="space-y-2 text-sm">
      <h3 className="font-semibold">{t('mulch.advice')}</h3>
      <ul className="space-y-2">
        {keyedByText(crops, ({ title }) => title).map(({ key, item: { entry, title } }) => {
          const days = mulchDaysText(entry, words);
          return (
            <li key={key} className="space-y-1">
              <p className="font-medium">{title}</p>
              <MulchRuleList rules={entry.rules} />
              {days && <p>{days}</p>}
            </li>
          );
        })}
      </ul>
      {warnings.length > 0 && (
        <ul aria-label={t('catalogue.caution')} className={`space-y-1 ${warningText}`}>
          {keyedByText(warnings, (text) => text).map(({ key, item }) => (
            <li key={key}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
