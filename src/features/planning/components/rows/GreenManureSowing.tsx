import type { GreenManureArea, GreenManureDraft, GreenManureProfile } from '@/domain/activities/greenManurePlan';
import { greenManureProfileLabels, greenManureProfiles, greenManureSowHelp } from '@/domain/activities/greenManurePlan';
import { sowingQuantity } from '@/domain/layout/areaPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Select } from '@/shared/ui/Select';
import { formatGrams } from '@/shared/units/mass';

// Sowing only, or a plan of when to cut it for one of the seasons.
const profileChoices = ['', ...greenManureProfiles] as const;

export function GreenManureSowing({
  area,
  plan,
  hasRegionalWindow,
  onProfile,
}: {
  area: GreenManureArea;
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
          values={profileChoices}
          onChoose={(profile) => onProfile(profile || undefined)}
        >
          <option value="">{t('greenManure.sowOnly')}</option>
          {greenManureProfiles.map((profile) => (
            <option key={profile} value={profile}>
              {t(greenManureProfileLabels[profile])}
            </option>
          ))}
        </Select>
      </label>
      <p>
        {t('greenManure.seedWeight', { mixture: display.seed(area.sowing), weight: formatGrams(total, locale, 2) })}
      </p>
      <ul className="list-disc space-y-1 pl-5">
        {area.mixture.components.map(({ crop: plant }, index) => (
          <li key={plantSelectionKey(plant)}>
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
