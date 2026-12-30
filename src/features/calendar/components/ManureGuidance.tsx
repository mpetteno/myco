import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

/**
 * The indications of the seed mixture an area is sown with as green manure, folded: its notes in
 * the catalogue, and without any, what holds for every green manure.
 */
export function ManureGuidance({ mixture }: { mixture: Pick<SeedMixture, 'id' | 'version' | 'name' | 'notes'> }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { id, version, name, notes } = mixture;
  return (
    <Disclosure
      title={t('care.manureGuidance')}
      description={display.field('seed_mixtures', { id, version }, 'name', name)}
      className="text-sm"
    >
      <p className="break-words whitespace-pre-wrap">
        {notes ? display.field('seed_mixtures', { id, version }, 'notes', notes) : t('care.manureGeneral')}
      </p>
    </Disclosure>
  );
}
