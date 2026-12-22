import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { useSeedMixtureForm } from '@/features/catalogue/seed-mixtures/hooks/useSeedMixtureForm';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { TextField } from '@/shared/ui/TextField';

import { MixtureComponentFields } from './MixtureComponentFields';

export function SeedMixtureForm({
  catalogue,
  current: given,
  onCancel,
  onSaved,
  readOnly = false,
}: {
  catalogue: PlantCatalogue;
  current?: SeedMixture;
  onCancel: () => void;
  readOnly?: boolean;
  onSaved: (mixture: SeedMixture) => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const mixture = useSeedMixtureForm({ catalogue, current: given, readOnly, onSaved, onCancel });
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
    readOnly,
  });
  return (
    <form ref={formRef} className="space-y-4" onSubmit={mixture.submit}>
      <CatalogueBack onBack={onCancel} disabled={pending} />
      <h3 className="font-semibold">{t(titleKey(readOnly, !!current))}</h3>
      {!readOnly && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <CatalogueLanguageField target={languageTarget('name', t('catalogue.label.name'), name)}>
        <TextField
          id="mixture-name"
          label={t('catalogue.label.name')}
          required
          maxLength={MAX_NAME_LENGTH}
          value={readOnly && current ? display.name('seed_mixtures', current) : name}
          disabled={pending || readOnly}
          onChange={(event) => mixture.change({ name: event.target.value })}
        />
      </CatalogueLanguageField>
      <CatalogueLanguageField target={languageTarget('notes', t('translation.notesOptional'), notes)}>
        <TextField
          id="mixture-notes"
          label={t('translation.notesOptional')}
          maxLength={MAX_NOTES_LENGTH}
          value={readOnly && current ? display.field('seed_mixtures', { id: current.id }, 'notes', notes) : notes}
          disabled={pending || readOnly}
          onChange={(event) => mixture.change({ notes: event.target.value })}
        />
      </CatalogueLanguageField>
      <MixtureComponentFields
        catalogue={catalogue}
        components={fields.components}
        disabled={pending || readOnly}
        onUpdate={mixture.update}
        onChange={(components) => mixture.change({ components })}
      />
      <ErrorText role="alert">{mixture.error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {mixture.message}
      </p>
      {!readOnly && (
        <Button type="submit" disabled={pending}>
          {t('translation.saveEntry')}
        </Button>
      )}
    </form>
  );
}

// A reader views the mixture; an administrator edits it, or adds one.
function titleKey(readOnly: boolean, existing: boolean): TranslationKey {
  if (readOnly) return 'translation.seedMixture';
  return existing ? 'translation.editMixture' : 'translation.addMixture';
}
