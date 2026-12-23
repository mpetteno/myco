import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { useSeedMixtureForm } from '@/features/catalogue/seed-mixtures/hooks/useSeedMixtureForm';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { CheckedForm } from '@/shared/ui/CheckedForm';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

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
  // A translatable field of this mixture, which its language button opens.
  const languageTarget = (field: string, label: string, sourceValue: string): CatalogueLanguageTarget => ({
    entity: 'seed_mixtures',
    current,
    field,
    label,
    sourceValue,
    disabled: pending,
  });
  return (
    <CheckedForm ref={formRef} check={mixture.check} className="space-y-4" onSubmit={mixture.submit}>
      <CatalogueBack onBack={onCancel} disabled={pending} />
      <h3 className="font-semibold">{current ? display.name('seed_mixtures', current) : t('catalogue.addMixture')}</h3>
      <Hint size="sm">{t('translation.editHint')}</Hint>
      <CatalogueLanguageField target={languageTarget('name', t('catalogue.label.name'), name)}>
        <TextField
          id="mixture-name"
          label={t('catalogue.label.name')}
          required
          maxLength={MAX_NAME_LENGTH}
          value={name}
          disabled={pending}
          onChange={(event) => mixture.change({ name: event.target.value })}
        />
      </CatalogueLanguageField>
      <CatalogueLanguageField target={languageTarget('notes', t('catalogue.notesOptional'), notes)}>
        <TextAreaField
          id="mixture-notes"
          label={t('catalogue.notesOptional')}
          maxLength={MAX_NOTES_LENGTH}
          value={notes}
          disabled={pending}
          onChange={(event) => mixture.change({ notes: event.target.value })}
        />
      </CatalogueLanguageField>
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
  );
}
