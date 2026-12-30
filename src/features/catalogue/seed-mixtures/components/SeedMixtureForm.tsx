import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { EntryTextField } from '@/features/catalogue/localization/components/EntryTextField';
import { TextEditsContext } from '@/features/catalogue/localization/hooks/textEditsContext';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useSeedMixtureForm } from '@/features/catalogue/seed-mixtures/hooks/useSeedMixtureForm';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { CheckedForm } from '@/shared/ui/CheckedForm';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

import { MixtureComponentFields } from './MixtureComponentFields';

export function SeedMixtureForm({
  catalogue,
  current: given,
  onCancel,
  onSaved,
}: {
  catalogue: PlantCatalogue;
  current?: SeedMixture;
  onCancel: () => void;
  onSaved: (mixture: SeedMixture) => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const mixture = useSeedMixtureForm({ catalogue, current: given, onSaved, onCancel });
  // The mixture as saved last, which the catalogue may not show yet.
  const current = mixture.entry;
  const { fields, pending, formRef } = mixture;
  const { name, notes } = fields;
  return (
    <TextEditsContext value={mixture.textEdits}>
      <CheckedForm ref={formRef} check={mixture.check} className="space-y-4" onSubmit={mixture.submit}>
        <CatalogueBack onBack={onCancel} disabled={pending} />
        <h3 className="font-semibold">
          {current ? display.name('seed_mixtures', current) : t('catalogue.addMixture')}
        </h3>
        <Hint size="sm">{t('translation.editHint')}</Hint>
        <EntryTextField
          id="mixture-name"
          name="name"
          entity="seed_mixtures"
          entry={current}
          value={name}
          disabled={pending}
          onChange={(value) => mixture.change({ name: value })}
        />
        <EntryTextField
          id="mixture-notes"
          name="notes"
          entity="seed_mixtures"
          entry={current}
          value={notes}
          disabled={pending}
          onChange={(value) => mixture.change({ notes: value })}
        />
        <MixtureComponentFields
          catalogue={catalogue}
          components={fields.components}
          disabled={pending}
          onUpdate={mixture.update}
          onChange={(components) => mixture.change({ components })}
        />
        <ErrorText role="alert">{mixture.error}</ErrorText>
        <StatusText>{mixture.message}</StatusText>
        <Button type="submit" busy={pending} busyLabel={t('common.saving')}>
          {t('catalogue.saveEntry')}
        </Button>
      </CheckedForm>
    </TextEditsContext>
  );
}
