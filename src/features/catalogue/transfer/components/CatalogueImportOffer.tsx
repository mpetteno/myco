import { useState } from 'react';

import { useCatalogueAdmin } from '@/features/catalogue/hooks/useCatalogueAdmin';
import { useCatalogueFileImport } from '@/features/catalogue/transfer/hooks/useCatalogueFileImport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

import { CatalogueImportControls } from './CatalogueImportControls';

/**
 * What can be done where the catalogue holds no planting calendar: a catalogue administrator
 * imports the catalogue here, anyone else is told to ask one. Nothing shows until the
 * administrator check answers; a check that fails counts as no.
 */
export function CatalogueImportOffer() {
  const { t } = useI18n();
  const admin = useCatalogueAdmin();
  if (!admin.known) return null;
  if (!admin.value) return <Hint size="sm">{t('catalogueTransfer.askAdministrator')}</Hint>;
  return <AdministratorImport />;
}

// Asks whether this environment accepts an import only for an administrator, who may make one.
function AdministratorImport() {
  const { t } = useI18n();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const fileImport = useCatalogueFileImport({ onStatus: setStatus, onError: setError });
  return (
    <div className="space-y-3">
      <CatalogueImportControls fileImport={fileImport} help={t('catalogueTransfer.importForCalendars')} />
      <StatusText>{status}</StatusText>
      <ErrorText role="alert">{error}</ErrorText>
    </div>
  );
}
