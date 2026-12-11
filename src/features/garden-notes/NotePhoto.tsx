import { PhotoPreview } from '../../shared/photos/PhotoPreview';
import { downloadNoteImage } from './noteRepository';

export function NotePhoto({ path }: { path?: string | null }) {
  return <PhotoPreview path={path} download={downloadNoteImage} />;
}
