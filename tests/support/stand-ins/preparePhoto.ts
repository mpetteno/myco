/*
 * The stand-in for preparePhoto in the UI tests: jsdom has no canvas to shrink an image, so the
 * chosen file comes back as a WebP of the same content.
 */

import type * as Real from '@/shared/photos/preparePhoto';

import { standsInFor } from './fixture';

export const preparePhoto: typeof Real.preparePhoto = async (file) =>
  new File([file], 'photo.webp', { type: 'image/webp' });

standsInFor<typeof Real>({ preparePhoto });
