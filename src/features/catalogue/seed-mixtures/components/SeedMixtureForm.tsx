import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture, SeedMixtureDetails } from '@/domain/catalogue/seedMixture';
import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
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
  current,
  onCancel,
  onSave,
  readOnly = false,
}: {
  catalogue: Catalogue;
  current?: SeedMixture;
  onCancel: () => void;
  readOnly?: boolean;
  onSave: (details: SeedMixtureDetails) => Promise<() => Promise<void>>;
}) {
  // The React Compiler cannot compile this: it reads, while rendering, an object that holds a ref.
  'use no memo';
  const { t } = useI18n();
  const display = useCatalogueText();
  const mixture = useSeedMixtureForm({ catalogue, current, readOnly, onSave, onCancel });
  const { draft, pending, reloadNeeded } = mixture;
  const { name, notes } = draft;
  return (
    <form ref={mixture.form} className="space-y-4" onSubmit={mixture.submit}>
      <CatalogueBack onBack={onCancel} disabled={pending} />
      <h3 className="font-semibold">{t(titleKey(readOnly, !!current))}</h3>
      {!readOnly && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <CatalogueLanguageField
        entity={'seed_mixtures'}
        current={current}
        field="name"
        label={t('catalogue.label.name')}
        sourceValue={name}
        disabled={pending || reloadNeeded}
        readOnly={readOnly}
      >
        <TextField
          id="mixture-name"
          label={t('catalogue.label.name')}
          required
          maxLength={MAX_NAME_LENGTH}
          value={readOnly && current ? display.name('seed_mixtures', current) : name}
          disabled={pending || readOnly || reloadNeeded}
          onChange={(event) => mixture.change({ name: event.target.value })}
        />
      </CatalogueLanguageField>
      <CatalogueLanguageField
        entity={'seed_mixtures'}
        current={current}
        field="notes"
        label={t('translation.notesOptional')}
        sourceValue={notes}
        disabled={pending || reloadNeeded}
        readOnly={readOnly}
      >
        <TextField
          id="mixture-notes"
          label={t('translation.notesOptional')}
          maxLength={MAX_NOTES_LENGTH}
          value={readOnly && current ? display.field('seed_mixtures', { id: current.id }, 'notes', notes) : notes}
          disabled={pending || readOnly || reloadNeeded}
          onChange={(event) => mixture.change({ notes: event.target.value })}
        />
      </CatalogueLanguageField>
      <MixtureComponentFields
        catalogue={catalogue}
        components={draft.components}
        disabled={pending || readOnly || reloadNeeded}
        onUpdate={mixture.update}
        onChange={(components) => mixture.change({ components })}
      />
      <ErrorText role="alert">{mixture.error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {mixture.message}
      </p>
      {reloadNeeded && (
        <Button variant="secondary" disabled={pending} onClick={() => void mixture.retryReload()}>
          {t('translation.refreshSaved')}
        </Button>
      )}
      {!readOnly && (
        <Button type="submit" disabled={pending || reloadNeeded}>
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
