import { useState } from 'react';

import { toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

/**
 * Asks the owner to confirm deleting a garden. A delete refused because someone changed the
 * garden offers Reload in its place: only the garden read again can be deleted.
 */
export function DeleteGardenDialog({
  name,
  onDelete,
  onReload,
  onCancel,
  onPending,
}: {
  name: string;
  onDelete: () => Promise<void>;
  onReload: () => Promise<void>;
  onCancel: () => void;
  onPending?: (pending: boolean) => void;
}) {
  const { t } = useI18n();
  // Only a Reload that succeeds, and replaces this dialog, clears a conflict.
  const [conflict, setConflict] = useState(false);
  async function run() {
    onPending?.(true);
    await (conflict ? onReload() : onDelete())
      .catch((problem: unknown) => {
        if (toDataError(problem).kind === 'conflict') setConflict(true);
        throw problem;
      })
      .finally(() => onPending?.(false));
  }
  return (
    <ConfirmSheet
      title={t('editor.deleteNamed', { name })}
      actionLabel={t(conflict ? 'editor.reloadGarden' : 'editor.deleteGarden')}
      busyLabel={t(conflict ? 'editor.reloadingGarden' : 'editor.deleting')}
      variant={conflict ? 'secondary' : 'danger'}
      cancelLabel={t('editor.keepGarden')}
      onConfirm={run}
      onCancel={onCancel}
    >
      <p>{t('editor.deleteHelp')}</p>
    </ConfirmSheet>
  );
}
