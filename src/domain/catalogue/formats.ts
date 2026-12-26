/*
 * The formats a crop or a cultivar comes in: the kind of seed or plant, such as F1, standard or
 * grafted. They are plain words the catalogue lists and an area's planting picks one of; the app
 * draws nothing from them. A cultivar with no list of its own offers its crop's.
 * See docs/catalogues.md, "Formats".
 */

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { Message } from '@/shared/i18n/i18n';

import type { Crop, PlantCatalogue, PlantCultivar } from './catalogue';

/** The most formats one crop or cultivar lists. The database's valid_formats checks the same. */
export const MAX_FORMATS = 20;

/** The formats to choose from for a crop, or for one of its cultivars when it lists its own. */
export function offeredFormats(
  crop: Pick<Crop, 'formats'> | undefined,
  cultivar?: Pick<PlantCultivar, 'formats'>,
): readonly string[] {
  return cultivar?.formats?.length ? cultivar.formats : (crop?.formats ?? []);
}

/** Every format a crop or a cultivar of the catalogue lists, each once as it was first written. */
export function usedFormats(catalogue: PlantCatalogue): string[] {
  const lists = [...catalogue.crops, ...(catalogue.cultivars ?? [])].flatMap((entry) => entry.formats ?? []);
  return [...new Map(lists.map((format) => [formatKey(format), format])).values()];
}

/** Whether a list already has the format, whatever its capitals and outer spaces. */
export function hasFormat(formats: readonly string[], format: string): boolean {
  return formats.some((item) => formatKey(item) === formatKey(format));
}

/** The list with one more format, trimmed; the same list when it is empty, there already or one too many. */
export function withFormatAdded(formats: readonly string[], format: string): readonly string[] {
  const added = format.trim();
  if (!added || added.length > MAX_NAME_LENGTH || hasFormat(formats, added) || formats.length >= MAX_FORMATS)
    return formats;
  return [...formats, added];
}

export function validateFormats(formats: readonly string[]): Message | null {
  const valid =
    formats.length <= MAX_FORMATS &&
    formats.every((format) => format.trim() && format.trim().length <= MAX_NAME_LENGTH) &&
    new Set(formats.map(formatKey)).size === formats.length;
  return valid ? null : { key: 'catalogue.invalidFormats' };
}

/** A list as a form holds it: one format on each line. */
export function formatsText(formats: readonly string[]): string {
  return formats.join('\n');
}

/** The list a form's text holds: its lines that say something, trimmed. */
export function textFormats(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

const formatKey = (format: string): string => format.trim().toLowerCase();
