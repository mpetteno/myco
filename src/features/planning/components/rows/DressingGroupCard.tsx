import { MIX, NO_DRESSING } from '@/domain/activities/dressingPlan';
import type { DressingGroup, DressingOption } from '@/domain/activities/dressingPlan';
import { amendmentPlace, materialName } from '@/features/calendar/utils/amendmentText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { mutedText, outlinedCard, warningText } from '@/shared/ui/classNames';
import { formatDosedArea } from '@/shared/units/area';
import { formatDay } from '@/shared/units/days';
import { formatMass } from '@/shared/units/mass';

import { DressingChoice } from './DressingChoice';

type Props = { group: DressingGroup; onChoose: (choice: string) => void };

// Why a group starts with nothing chosen.
const statusNotes = { covered: 'amendment.covered', mulched: 'amendment.mulched' } as const;

/** The advice for areas that ask for the same dressing: the mix, each material alone, or nothing. */
export function DressingGroupCard({ group, onChoose }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { status, options, choice, past } = group;
  const names = (crops: DressingGroup['crops']) => formatList(new Set(crops.map(display.crop)), locale);

  // What an option gives: its materials with their amounts, or why it gives nothing.
  function amounts({ key, parts, unsuitable }: DressingOption) {
    if (unsuitable) return t('amendment.unsuitable');
    if (!parts.length) return t('amendment.notNeeded');
    return parts
      .map(({ material, grams }) => {
        const amount = formatMass(grams, locale);
        return key === MIX ? `${amount} ${materialName(material, display)}` : amount;
      })
      .join(' + ');
  }

  return (
    <fieldset className={`min-w-0 space-y-2 ${outlinedCard}`}>
      <legend className="px-1 font-semibold first-letter:uppercase">
        {amendmentPlace(group.areas, t, locale)} · {formatDosedArea(group.areaCm2, locale)}
      </legend>
      <p className="break-words">{names(group.crops)}</p>
      {group.unknownCrops.length > 0 && (
        <p className={warningText}>{t('amendment.unknownCrops', { crops: names(group.unknownCrops) })}</p>
      )}
      {status === 'unknown' && !group.unknownCrops.length && <p>{t('amendment.noMaterial')}</p>}
      {(status === 'covered' || status === 'mulched') && <p>{t(statusNotes[status])}</p>}
      {past.map(({ date, line, grams, counted }) => (
        <p key={`${date}:${line.id}`} className={mutedText}>
          {t(counted && line.fullDose ? 'amendment.spreadCounted' : 'amendment.spreadOld', {
            date: formatDay(date, locale),
            amount: formatMass(Math.round(grams), locale),
            material: line.name,
          })}
        </p>
      ))}
      {status !== 'unknown' && (
        <div className="space-y-2">
          {options.map((option) => (
            <DressingChoice
              key={option.key}
              label={
                option.key === MIX || !option.material
                  ? t('amendment.mix')
                  : t('amendment.alone', { material: materialName(option.material, display) })
              }
              detail={amounts(option)}
              chosen={choice === option.key}
              disabled={option.unsuitable}
              onChoose={() => onChoose(option.key)}
            />
          ))}
          <DressingChoice
            label={t('amendment.none')}
            chosen={choice === NO_DRESSING}
            onChoose={() => onChoose(NO_DRESSING)}
          />
        </div>
      )}
    </fieldset>
  );
}
