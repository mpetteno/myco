import { useState } from 'react';

import { toDataError } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { ButtonVariant } from '@/shared/ui/Button';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

const offerKinds = ['delete', 'reload'] as const;

// What the dialog offers: the delete, or Reload once a delete was refused because the garden changed.
type Offer = (typeof offerKinds)[number];

// The words and the look of each offer.
const offers: Record<
  Offer,
  { action: TranslationKey; busy: TranslationKey; variant: Extract<ButtonVariant, 'danger' | 'secondary'> }
> = {
  delete: { action: 'editor.deleteGarden', busy: 'editor.deleting', variant: 'danger' },
  reload: { action: 'editor.reloadGarden', busy: 'editor.reloadingGarden', variant: 'secondary' },
};

/**
 * Asks the owner to confirm deleting a garden. A delete refused because someone changed the
 * garden offers Reload in its place: only the garden read again can be deleted.
 */
export function DeleteGardenDialog({
  name,
  onDelete,
  onReload,
  onCancel,
}: {
  name: string;
  onDelete: () => Promise<void>;
  onReload: () => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  // Only a Reload that succeeds, and replaces this dialog, offers the delete again.
  const [offer, setOffer] = useState<Offer>('delete');
  const words = offers[offer];
  async function run() {
    await (offer === 'reload' ? onReload() : onDelete()).catch((problem: unknown) => {
      if (toDataError(problem).kind === 'conflict') setOffer('reload');
      throw problem;
    });
  }
  return (
    <ConfirmSheet
      title={t('editor.deleteNamed', { name })}
      actionLabel={t(words.action)}
      busyLabel={t(words.busy)}
      variant={words.variant}
      cancelLabel={t('editor.keepGarden')}
      onConfirm={run}
      onCancel={onCancel}
    >
      <p>{t('editor.deleteHelp')}</p>
    </ConfirmSheet>
  );
}
