import { useEffect, useRef, useState } from 'react';

import { downloadNoteImage } from '@/features/notes/api/noteRepository';
import { PhotoPreview } from '@/shared/photos/PhotoPreview';

export function NotePhoto({ path, lazy = false }: { path?: string | null; lazy?: boolean }) {
  const placeholder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(!lazy || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (!placeholder.current || near) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true);
      },
      { rootMargin: '200px' },
    );
    observer.observe(placeholder.current);
    return () => observer.disconnect();
  }, [near, path]);
  if (!path) return null;
  return near ? (
    <PhotoPreview path={path} download={downloadNoteImage} />
  ) : (
    <div ref={placeholder} aria-hidden="true" className="h-16" />
  );
}
