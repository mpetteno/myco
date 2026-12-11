import { useEffect, useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { downloadNoteImage } from './noteRepository';

export function NotePhoto({ path, file }: { path?: string | null; file?: File }) {
  const { t } = useI18n();
  const source = file ?? path;
  const [photo, setPhoto] = useState<{ source: string | File; url: string | null }>();
  useEffect(() => {
    if (!source) return;
    let active = true;
    let url: string | undefined;
    function show(blob: Blob) {
      if (!active || !source) return;
      url = URL.createObjectURL(blob);
      setPhoto({ source, url });
    }
    if (typeof source !== 'string') show(source);
    else void downloadNoteImage(source).then(show, () => {
      if (active) setPhoto({ source, url: null });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source]);

  if (!photo || photo.source !== source) return null;
  if (!photo.url) return <p className="text-sm">{t('notes.imageFailed')}</p>;
  return <img src={photo.url} alt={t('notes.imageDescription')} className="max-h-64 max-w-full rounded-lg object-contain" />;
}
