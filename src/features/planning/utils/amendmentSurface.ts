/* The surface an amendment covers, in square metres, as the reader writes numbers. */

import type { AmendmentTarget } from '@/domain/activities/preparationAmendments';
import { CM2_PER_M2 } from '@/shared/units/area';

export const amendmentSurface = ({ bounds }: AmendmentTarget, locale: string): string =>
  `${((bounds.widthCm * bounds.lengthCm) / CM2_PER_M2).toLocaleString(locale, { maximumFractionDigits: 4 })} m²`;
