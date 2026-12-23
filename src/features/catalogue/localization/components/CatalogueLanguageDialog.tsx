import { useState } from 'react';
import type { ComponentProps } from 'react';

import type { CatalogueEntity } from '@/domain/catalogue/catalogueTranslation';
import { useCatalogueTranslations } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useLanguageDraft } from '@/features/catalogue/localization/hooks/useLanguageDraft';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';

import { LanguageForm } from './LanguageForm';

// What the dialog shows: a hint to save first, a failed read, a missing entry, the form or nothing yet.
type DialogView = 'saveFirst' | 'failed' | 'unavailable' | 'form' | 'waiting';

type Props = {
  entity: CatalogueEntity;
  current?: { id: string; version: number };
  field: string;
  sourceValue: string;
  readOnly?: boolean;
  onClose: () => void;
};

/**
 * The languages of one field of a catalogue entry. The form starts over on what was read: it is
 * keyed by the entry, its source version and each reload, and holds its draft while it shows.
 */
export function CatalogueLanguageDialog({ entity, current, field, sourceValue, readOnly = false, onClose }: Props) {
  const { t } = useI18n(),
    state = useCatalogueTranslations();
  const [revision, setRevision] = useState(0);
  async function reload() {
    await state.reload();
    setRevision((value) => value + 1);
  }
  const entry = state.translations.entries.find((row) => row.entity === entity && row.entry_id === current?.id);
  const sourceChanged = !!entry && !!current && (entry.source[field] ?? '').trim() !== sourceValue.trim();
  // An entry saved a moment ago shows once the translations, read again after its save, name it.
  const view = dialogView({ saved: !!current, failed: !!state.error, reading: state.loading, found: !!entry });
  if (view === 'form' && entry)
    return (
      <LanguageEditor
        key={`${entry.entry_id}:${entry.source_version}:${revision}`}
        entry={entry}
        initialField={field}
        readOnly={readOnly || sourceChanged}
        sourceChanged={sourceChanged}
        onClose={onClose}
        onReload={reload}
      />
    );
  return (
    <Sheet title={t('translation.dialog')} onClose={onClose} full>
      {view === 'saveFirst' && <p>{t('translation.saveFirst')}</p>}
      {view === 'failed' && state.error && (
        <div className="space-y-3">
          <ErrorText role="alert">{errorText(state.error, t)}</ErrorText>
          <Button variant="secondary" disabled={state.loading} onClick={() => void reload()}>
            {t('translation.refresh')}
          </Button>
        </div>
      )}
      {view === 'unavailable' && <ErrorText role="alert">{t('translation.unavailable')}</ErrorText>}
      <Button type="button" variant="secondary" onClick={onClose}>
        {t('translation.close')}
      </Button>
    </Sheet>
  );
}

// The dialog with the form and its draft; the dialog stays open while a save runs.
function LanguageEditor(props: Omit<ComponentProps<typeof LanguageForm>, 'draft'>) {
  const { t } = useI18n();
  const draft = useLanguageDraft({ entry: props.entry, readOnly: props.readOnly });
  return (
    <Sheet title={t('translation.dialog')} dismissible={!draft.pending} onClose={props.onClose} full>
      <LanguageForm {...props} draft={draft} />
    </Sheet>
  );
}

function dialogView({
  saved,
  failed,
  reading,
  found,
}: {
  saved: boolean;
  failed: boolean;
  reading: boolean;
  found: boolean;
}): DialogView {
  if (!saved) return 'saveFirst';
  if (found) return 'form';
  if (reading) return 'waiting';
  return failed ? 'failed' : 'unavailable';
}
