import { useI18n } from '@/shared/i18n/I18nProvider';

import { usePhotoUrl } from './usePhotoUrl';

/** A saved photo by its path, or a file chosen now; nothing until it can be shown. */
export function PhotoPreview({ path, file }: { path?: string | null; file?: File }) {
  const { t } = useI18n();
  const photo = usePhotoUrl(file ?? path ?? undefined);
  if (photo.failed) return <p className="text-sm">{t('notes.imageFailed')}</p>;
  if (!photo.url) return null;
  return (
    <img src={photo.url} alt={t('notes.imageDescription')} className="max-h-64 max-w-full rounded-lg object-contain" />
  );
}
