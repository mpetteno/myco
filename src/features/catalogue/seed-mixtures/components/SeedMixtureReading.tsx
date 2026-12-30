import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture, SeedMixtureComponent } from '@/domain/catalogue/seedMixture';
import { EntryReading } from '@/features/catalogue/components/EntryReading';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ValueList } from '@/shared/ui/ValueList';

type Props = { catalogue: PlantCatalogue; mixture: SeedMixture; onBack: () => void };

/** A seed mixture's page for a person who may only read the catalogue: its notes, and each crop with its share. */
export function SeedMixtureReading({ catalogue, mixture, onBack }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const percent = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  function componentName({ cropId, cultivarId }: SeedMixtureComponent): string {
    const crop = catalogue.crops.find((item) => item.id === cropId);
    const cultivar = cultivarId ? catalogue.cultivars?.find((item) => item.id === cultivarId) : undefined;
    const name = crop ? display.name('crops', crop) : t('catalogue.unknownPlant');
    return cultivar ? `${name} · ${display.name('plant_cultivars', cultivar)}` : name;
  }
  return (
    <EntryReading
      title={display.name('seed_mixtures', mixture)}
      onBack={onBack}
      values={[
        {
          label: t('catalogue.label.notes'),
          value: display.field('seed_mixtures', { id: mixture.id }, 'notes', mixture.notes),
          wide: true,
        },
      ]}
    >
      <section className="space-y-3">
        <h4 className="font-medium">{t('catalogue.mixtureComponents')}</h4>
        <ValueList
          values={mixture.components.map((component) => ({
            label: componentName(component),
            value: `${percent.format(component.percentage)}%`,
          }))}
        />
      </section>
    </EntryReading>
  );
}
