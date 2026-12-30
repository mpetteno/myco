import { areaNumberList } from '@/domain/layout/areaOrder';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { areasByMulch } from '@/domain/layout/mulchPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { mutedText } from '@/shared/ui/classNames';

/**
 * What a bed is mulched with, by type: a type every area has is said of the bed, and any other
 * names its areas by their numbers.
 */
export function MulchTypesSummary({ areas }: { areas: readonly PlanArea[] }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  if (!areas.length) return null;
  const types = areasByMulch(areas).map(({ material, numbers }) => ({
    id: material.id,
    name: display.material(material),
    numbers,
  }));
  const everywhere = types.filter(({ numbers }) => numbers.length === areas.length);
  const somewhere = types
    .filter(({ numbers }) => numbers.length < areas.length)
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  return (
    <section aria-label={t('mulch.title')} className="space-y-2">
      <h3 className="font-semibold">{t('mulch.title')}</h3>
      {!types.length && <p className={mutedText}>{t('mulch.none')}</p>}
      {everywhere.length > 0 && (
        <p>
          {t('mulch.wholeBed', {
            materials: formatList(
              everywhere.map(({ name }) => withinSentence(name, locale)),
              locale,
            ),
          })}
        </p>
      )}
      {somewhere.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {somewhere.map(({ id, name, numbers }) => (
            <li key={id} className="break-words">
              {name}: {t('mulch.areaNumbers', { count: numbers.length, numbers: areaNumberList(numbers, locale) })}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// A name in the middle of a sentence: "Straw" is written "straw", while "PVC film" and "Landscape Fabric", with another
// capital, stay as they are.
function withinSentence(name: string, locale: string): string {
  const [first = ''] = name;
  const rest = name.slice(first.length);
  return rest === rest.toLocaleLowerCase(locale) ? first.toLocaleLowerCase(locale) + rest : name;
}
