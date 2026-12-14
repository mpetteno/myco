import {
  greenManureCutWindow,
  isGreenManureProfile,
  greenManureSowHelp,
  greenManureCutHelp,
} from '@/domain/activities/greenManurePlan';
import type { greenManureArea, GreenManureDraft, GreenManureProfile } from '@/domain/activities/greenManurePlan';
import { formatPlanningDay, formatPlanningRange } from '@/domain/advice/activityTiming';
import { sowingQuantity } from '@/domain/layout/areaPlan';
import { useCatalogueText } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { warningText } from '@/shared/ui/classNames';
import { Select } from '@/shared/ui/SelectField';
import { formatGrams } from '@/shared/units/mass';

export function GreenManureSowing({
  area,
  plan,
  hasRegionalWindow,
  onProfile,
}: {
  area: NonNullable<ReturnType<typeof greenManureArea>>;
  plan?: GreenManureDraft;
  hasRegionalWindow: boolean;
  onProfile: (profile: GreenManureProfile | undefined) => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { total, components } = sowingQuantity(area);
  return (
    <div className="space-y-2 text-sm">
      <label className="block">
        {t('greenManure.profile')}
        <Select
          className="mt-1 w-full"
          value={plan?.profile ?? ''}
          onChange={(event) => {
            const profile = event.target.value;
            onProfile(isGreenManureProfile(profile) ? profile : undefined);
          }}
        >
          <option value="">{t('greenManure.sowOnly')}</option>
          <option value="autumn">{t('greenManure.autumn')}</option>
          <option value="spring">{t('greenManure.spring')}</option>
        </Select>
      </label>
      <p>
        {t('greenManure.seedWeight', { mixture: display.seed(area.sowing), weight: formatGrams(total, locale, 2) })}
      </p>
      <ul className="list-disc space-y-1 pl-5">
        {area.mixture.components.map(({ plant }, index) => (
          <li key={JSON.stringify([plant.id, plant.cultivarId])}>
            {t('greenManure.component', {
              plant: display.plant(plant),
              weight: formatGrams(components[index].grams, locale, 2),
            })}
          </li>
        ))}
      </ul>
      {plan && (
        <>
          <p>{t(greenManureSowHelp[plan.profile])}</p>
          {!hasRegionalWindow && <p>{t('greenManure.manualSowing')}</p>}
        </>
      )}
    </div>
  );
}

export function GreenManureCutAdvice({
  profile,
  sowingDate,
  cutDate,
  nextCropDate,
  onUseDate,
}: {
  profile: GreenManureProfile;
  sowingDate: string;
  cutDate: string;
  nextCropDate?: string;
  onUseDate?: (date: string) => void;
}) {
  const { t, locale } = useI18n();
  const window = greenManureCutWindow(profile, sowingDate);
  return (
    <div className="space-y-2 text-sm">
      {window && <p>{t('greenManure.cutWindow', { range: formatPlanningRange(locale, window) })}</p>}
      <p>{t(greenManureCutHelp[profile])}</p>
      {window && onUseDate && (
        <div className="inline-block">
          <Button type="button" variant="secondary" onClick={() => onUseDate(window.start)}>
            {t('planning.useSuggestedDate', { date: formatPlanningDay(locale, window.start) })}
          </Button>
        </div>
      )}
      {cutDate && nextCropDate && nextCropDate < cutDate && (
        <p role="status" className={warningText}>
          {t('greenManure.nextCropConflict')}
        </p>
      )}
    </div>
  );
}
