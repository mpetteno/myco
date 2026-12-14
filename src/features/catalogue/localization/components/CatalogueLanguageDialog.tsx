import { useEffect, useRef, useState } from 'react';

import type { CatalogueEntity } from '@/domain/catalogue/catalogueTranslation';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { useCatalogueTranslations } from './CatalogueTranslationsProvider';
import { type LanguageFormHandle, LanguageForm } from './LanguageForm';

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
  const [ready, setReady] = useState(false),
    [revision, setRevision] = useState(0),
    [pending, setPending] = useState(false);
  const bridge = useRef<LanguageFormHandle>(null),
    alive = useRef(true);
  // Fetch before mounting the form; an external catalogue save may have changed
  // both the source revision and independent translation versions.
  async function reload() {
    setReady(false);
    await state.refresh();
    if (alive.current) {
      setRevision((value) => value + 1);
      setReady(true);
    }
  }
  useEffect(() => {
    alive.current = true;
    if (current) void reload();
    else setReady(true);
    return () => {
      alive.current = false;
    };
  }, [entity, current?.id]);
  const entry = state.data.entries.find((row) => row.entity === entity && row.entry_id === current?.id);
  const sourceChanged = entry && current && (entry.source[field] ?? '').trim() !== sourceValue.trim();
  return (
    <Sheet
      title={t('language.dialog')}
      dismissible={!pending}
      onClose={() => (bridge.current ? bridge.current.close() : onClose())}
      phone={{ full: true, onNavigateAway: onClose }}
    >
      {!current ? (
        <p>{t('language.saveFirst')}</p>
      ) : state.error ? (
        <div className="space-y-3">
          <p role="alert">{storageErrorText(state.error, t)}</p>
          <Button variant="secondary" disabled={state.loading} onClick={() => void reload()}>
            {t('translation.refresh')}
          </Button>
        </div>
      ) : ready && !entry ? (
        <p role="alert">{t('translation.unavailable')}</p>
      ) : ready && entry ? (
        <LanguageForm
          key={`${entry.entry_id}:${revision}`}
          entry={entry}
          initialField={field}
          readOnly={readOnly || !!sourceChanged}
          sourceChanged={!!sourceChanged}
          bridge={bridge}
          onClose={onClose}
          onReload={reload}
          onPending={setPending}
        />
      ) : null}
      {(!current || !ready || !!state.error || !entry) && (
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
          {t('language.close')}
        </Button>
      )}
    </Sheet>
  );
}
