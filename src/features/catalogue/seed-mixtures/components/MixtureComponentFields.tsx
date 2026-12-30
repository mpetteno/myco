import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { MAX_MIXTURE_COMPONENTS } from '@/domain/catalogue/seedMixture';
import type { SeedMixtureComponent } from '@/domain/catalogue/seedMixture';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { MixtureComponentRow } from './MixtureComponentRow';

type Props = {
  catalogue: PlantCatalogue;
  components: readonly SeedMixtureComponent[];
  disabled: boolean;
  onUpdate: (index: number, values: Partial<SeedMixtureComponent>) => void;
  onChange: (components: readonly SeedMixtureComponent[]) => void;
};

/** The crops of a seed mixture, each with an optional cultivar and its share, and their total. */
export function MixtureComponentFields({ catalogue, components, disabled, onUpdate, onChange }: Props) {
  const { t } = useI18n();
  return (
    <fieldset className="space-y-3">
      <legend className="font-medium">{t('catalogue.mixtureComponents')}</legend>
      {components.map((component, index) => (
        <MixtureComponentRow
          // oxlint-disable-next-line react/no-array-index-key -- the rows have no identity and every field is controlled; by position, the focus stays on the same control when a row is removed
          key={index}
          catalogue={catalogue}
          component={component}
          index={index}
          disabled={disabled}
          removable={components.length > 1}
          onUpdate={(values) => onUpdate(index, values)}
          onRemove={() => onChange(components.filter((_, other) => other !== index))}
        />
      ))}
      <StatusText>
        {t('catalogue.totalPercentage', {
          value: Number(components.reduce((sum, item) => sum + item.percentage, 0).toFixed(6)),
        })}
      </StatusText>
      <Button
        variant="secondary"
        disabled={disabled || components.length >= MAX_MIXTURE_COMPONENTS}
        onClick={() => onChange([...components, { cropId: '', cultivarId: null, percentage: 0 }])}
      >
        {t('catalogue.addComponent')}
      </Button>
    </fieldset>
  );
}
