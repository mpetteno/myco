import { useRef, useState } from 'react';

import type { CatalogueEntity } from '@/domain/catalogue/catalogueTranslation';
import { useCatalogueTranslations } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { type LanguageFormHandle, LanguageForm } from './LanguageForm';

// What the dialog shows: a hint to save first, a failed read, a missing entry, the form or nothing yet.
type DialogView = 'saveFirst' | 'failed' | 'unavailable' | 'form' | 'waiting';

export function CatalogueLanguageDialog({
  entity,
  current,
  field,
  sourceValue,
  readOnly = false,
  onClose,
}: {
  entity: CatalogueEntity;
  current?: { id: string; version: number };
  field: string;
  sourceValue: string;
  readOnly?: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n(),
    state = useCatalogueTranslations();
  const [revision, setRevision] = useState(0),
    [pending, setPending] = useState(false);
  const bridge = useRef<LanguageFormHandle>(null);
  // The form starts over on what was read: its fields are a copy of the translations it opened with.
  async function reload() {
    await state.refresh();
    setRevision((value) => value + 1);
  }
  const entry = state.data.entries.find((row) => row.entity === entity && row.entry_id === current?.id);
  const sourceChanged = entry && current && (entry.source[field] ?? '').trim() !== sourceValue.trim();
  // An entry saved a moment ago shows once the translations, read again after its save, name it.
  const view = dialogView({ saved: !!current, failed: !!state.error, reading: state.loading, found: !!entry });
  return (
    <Sheet
      title={t('language.dialog')}
      dismissible={!pending}
      onClose={() => (bridge.current ? bridge.current.close() : onClose())}
      phone={{ full: true, onNavigateAway: onClose }}
    >
      {view === 'saveFirst' && <p>{t('language.saveFirst')}</p>}
      {view === 'failed' && state.error && (
        <div className="space-y-3">
          <p role="alert">{errorText(state.error, t)}</p>
          <Button variant="secondary" disabled={state.loading} onClick={() => void reload()}>
            {t('translation.refresh')}
          </Button>
        </div>
      )}
      {view === 'unavailable' && <p role="alert">{t('translation.unavailable')}</p>}
      {view === 'form' && entry && (
        <LanguageForm
          key={`${entry.entry_id}:${entry.source_version}:${revision}`}
          entry={entry}
          initialField={field}
          readOnly={readOnly || !!sourceChanged}
          sourceChanged={!!sourceChanged}
          bridge={bridge}
          onClose={onClose}
          onReload={reload}
          onPending={setPending}
        />
      )}
      {view !== 'form' && (
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
          {t('language.close')}
        </Button>
      )}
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
