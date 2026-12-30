/*
 * The query of a saved photo. A photo never changes under its path, so it is downloaded once and
 * kept as long as the person stays signed in: the store goes with the person (src/app/App.tsx),
 * and nothing of it stays in the browser's own cache. See docs/architecture.md, "Loaded data".
 */

import { skipToken } from '@tanstack/react-query';

import type { Query } from '@/shared/types/query';

import { downloadPhoto } from './photoRepository';

/** The saved photo at `path`; nothing without one. */
export const photoQuery = (path: string | undefined): Query<Blob> => ({
  queryKey: ['photo', path ?? ''],
  queryFn: path ? () => downloadPhoto(path) : skipToken,
});
