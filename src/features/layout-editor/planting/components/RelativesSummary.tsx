import { RELATIVES_DISTANCE_CM } from '@/domain/advice/cropRelatives';
import type { FamilyRelatives } from '@/domain/advice/cropRelatives';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { warningText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { formatLengthIn } from '@/shared/units/length';

/** The crops of a bed that stand too close to another of their family, one line for each family. */
export function RelativesSummary({ relatives }: { relatives: readonly FamilyRelatives[] }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  if (!relatives.length) return null;
  const families = relatives.map(({ family, crops }) => ({
    id: family.familyId,
    name: display.field(
      'plant_families',
      { id: family.familyId, version: family.familyVersion },
      'name',
      family.familyName,
    ),
    crops: formatList(
      crops.map(display.crop).sort((a, b) => a.localeCompare(b, locale)),
      locale,
    ),
  }));
  return (
    <section aria-label={t('editor.relatives')} className="space-y-1">
      <h3 className={`font-semibold ${warningText}`}>{t('editor.relatives')}</h3>
      <Hint>{t('editor.relativesBasis', { distance: formatLengthIn('m', RELATIVES_DISTANCE_CM, locale) })}</Hint>
      <ul className="list-disc space-y-1 pl-5">
        {families.map(({ id, name, crops }) => (
          <li key={id} className="break-words">
            {name}: {crops}
          </li>
        ))}
      </ul>
    </section>
  );
}
