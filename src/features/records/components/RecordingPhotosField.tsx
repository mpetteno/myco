import { MAX_WORK_PHOTOS } from '@/domain/calendar/workPhotos';
import type { RecordingPhotos } from '@/features/records/hooks/useRecordingPhotos';
import { PhotosField } from '@/shared/photos/PhotosField';

type Props = {
  photos: RecordingPhotos;
  /** The title of the work, which names its photos. */
  name: string;
  disabled: boolean;
};

/** The photos of work as it is recorded. */
export function RecordingPhotosField({ photos, name, disabled }: Props) {
  return <PhotosField draft={photos} max={MAX_WORK_PHOTOS} name={name} disabled={disabled} />;
}
