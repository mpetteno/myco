import { useI18n } from '../../shared/i18n/I18nProvider';
import { formatGrams } from '../../shared/units/mass';
import { Button } from '../../shared/ui/Button';
import { Select } from '../../shared/ui/SelectField';
import { sowingQuantity } from '../area-editor/areaPlan';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { formatPlanningDay, formatPlanningRange } from '../suggestions/activityTiming';
import { ActivityDateAdvice } from './ActivityTimingAdvice';
import { greenManureCutWindow, isGreenManureProfile } from './greenManurePlan';
import type { greenManureArea, GreenManureDraft, GreenManureProfile } from './greenManurePlan';

const field = 'block min-h-11 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm dark:border-stone-700 dark:bg-stone-900';

export function GreenManureSowing({ area, plan, hasRegionalWindow, onProfile }: {
  area: NonNullable<ReturnType<typeof greenManureArea>>;
  plan?: GreenManureDraft;
  hasRegionalWindow: boolean;
  onProfile: (profile: GreenManureProfile | undefined) => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { total, components } = sowingQuantity(area);
  return <div className="space-y-2 text-sm">
    <label className="block">{t('greenManure.profile')}
      <Select className="mt-1 w-full" value={plan?.profile ?? ''} onChange={event => {
        const profile = event.target.value;
        onProfile(isGreenManureProfile(profile) ? profile : undefined);
      }}>
        <option value="">{t('greenManure.sowOnly')}</option>
        <option value="autumn">{t('greenManure.autumn')}</option>
        <option value="spring">{t('greenManure.spring')}</option>
      </Select>
    </label>
    <p>{t('greenManure.seedWeight', { mixture: display.seed(area.sowing), weight: formatGrams(total, locale, 2) })}</p>
    <ul className="list-disc space-y-1 pl-5">
      {area.mixture.components.map(({ plant }, index) => <li key={JSON.stringify([plant.id, plant.cultivarId])}>
        {t('greenManure.component', { plant: display.plant(plant), weight: formatGrams(components[index].grams, locale, 2) })}
      </li>)}
    </ul>
    {plan && <>
      <p>{t(`greenManure.sowHelp.${plan.profile}`)}</p>
      {!hasRegionalWindow && <p>{t('greenManure.manualSowing')}</p>}
    </>}
  </div>;
}

export function GreenManureCutAdvice({ profile, sowingDate, cutDate, nextCropDate, onUseDate }: {
  profile: GreenManureProfile; sowingDate: string; cutDate: string; nextCropDate?: string; onUseDate?: (date: string) => void;
}) {
  const { t, locale } = useI18n();
  const window = greenManureCutWindow(profile, sowingDate);
  return <div className="space-y-2 text-sm">
    {window && <p>{t('greenManure.cutWindow', { range: formatPlanningRange(locale, window) })}</p>}
    <p>{t(`greenManure.cutHelp.${profile}`)}</p>
    {window && onUseDate && <div className="inline-block">
      <Button type="button" variant="secondary" onClick={() => onUseDate(window.start)}>
        {t('planning.useSuggestedDate', { date: formatPlanningDay(locale, window.start) })}
      </Button>
    </div>}
    {cutDate && nextCropDate && nextCropDate < cutDate && <p role="status" className="text-amber-800 dark:text-amber-300">
      {t('greenManure.nextCropConflict')}
    </p>}
  </div>;
}

export function GreenManureCutFields({ plan, sowingDate, today, missingDate, onChange }: {
  plan: GreenManureDraft; sowingDate: string; today: string; missingDate: boolean; onChange: (plan: GreenManureDraft) => void;
}) {
  const { t } = useI18n();
  return <div className="space-y-2 border-t border-stone-200 pt-3 text-sm dark:border-stone-700">
    <h4 className="font-semibold">{t('greenManure.cut')}</h4>
    <GreenManureCutAdvice profile={plan.profile} sowingDate={sowingDate} cutDate={plan.cutDate}
      nextCropDate={plan.nextCropDate} onUseDate={cutDate => onChange({ ...plan, cutDate })} />
    <ActivityDateAdvice label={t('greenManure.cutDate')} date={plan.cutDate} today={today} minDay={sowingDate}
      missingDate={missingDate} onDate={cutDate => onChange({ ...plan, cutDate })} />
    <label className="block">{t('greenManure.nextCrop')}
      <input type="date" min="0001-01-01" max="9999-12-31" className={field}
        value={plan.nextCropDate ?? ''} onChange={event => onChange({ ...plan, nextCropDate: event.target.value || undefined })} />
    </label>
  </div>;
}
