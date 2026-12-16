import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { CatalogueEntity } from '@/domain/catalogue/catalogueTranslation';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { useCatalogueTranslations } from './CatalogueTranslationsProvider';
import { type LanguageFormHandle, LanguageForm } from './LanguageForm';

// What the dialog shows: a hint to save first, a load failure, a missing entry, the form or nothing yet.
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
  // The React Compiler cannot compile this: it uses a function above its declaration.
  'use no memo';
  const { t } = useI18n(),
    state = useCatalogueTranslations();
  const [ready, setReady] = useState(false),
    [revision, setRevision] = useState(0),
    [pending, setPending] = useState(false);
  const bridge = useRef<LanguageFormHandle>(null),
    alive = useRef(true);
  // Another entry hides the form until its translations are fetched again.
  if (useChanged([entity, current?.id])) setReady(false);
  const load = useEffectEvent(() => {
    if (current) void fetchEntry();
  });
  useEffect(() => {
    const living = alive;
    living.current = true;
    load();
    return () => {
      living.current = false;
    };
  }, [entity, current?.id]);
  async function reload() {
    setReady(false);
    await fetchEntry();
  }
  // Fetch before mounting the form; an external catalogue save may have changed
  // both the source revision and independent translation versions.
  async function fetchEntry() {
    await state.refresh();
    if (alive.current) {
      setRevision((value) => value + 1);
      setReady(true);
    }
  }
  const entry = state.data.entries.find((row) => row.entity === entity && row.entry_id === current?.id);
  const sourceChanged = entry && current && (entry.source[field] ?? '').trim() !== sourceValue.trim();
  const view = dialogView({ saved: !!current, failed: !!state.error, ready, found: !!entry });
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
          <p role="alert">{storageErrorText(state.error, t)}</p>
          <Button variant="secondary" disabled={state.loading} onClick={() => void reload()}>
            {t('translation.refresh')}
          </Button>
        </div>
      )}
      {view === 'unavailable' && <p role="alert">{t('translation.unavailable')}</p>}
      {view === 'form' && entry && (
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
      )}
      {(!current || !ready || !!state.error || !entry) && (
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
  ready,
  found,
}: {
  saved: boolean;
  failed: boolean;
  ready: boolean;
  found: boolean;
}): DialogView {
  if (!saved) return 'saveFirst';
  if (failed) return 'failed';
  if (!ready) return 'waiting';
  return found ? 'form' : 'unavailable';
}
