import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { usePhotoUrl } from './usePhotoUrl';

type Props = {
  path?: string | null;
  file?: File;
  /** What the photo is of, or empty for something with no name yet. Without it, the photo is a note's. */
  name?: string;
  /** Called when the browser cannot draw the photo. */
  onError?: () => void;
};

/** A saved photo by its path, or a file chosen now; nothing until it can be shown. */
export function PhotoPreview({ path, file, name, onError }: Props) {
  const { t } = useI18n();
  const photo = usePhotoUrl(file ?? path ?? undefined);
  if (photo.failed) return <p className="text-sm">{t('photo.loadFailed')}</p>;
  if (!photo.url) return null;
  const alt = name === undefined ? t('photo.description') : photoOf(name, t);
  return <img src={photo.url} alt={alt} onError={onError} className="max-h-64 max-w-full rounded-lg object-contain" />;
}

const photoOf = (name: string, t: Translator) => (name.trim() ? t('photo.of', { name }) : t('photo.unnamed'));
