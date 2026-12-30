/*
 * The file a garden is exported to and imported from: its shape, the checks a chosen file passes
 * before anything is sent, what it holds and its name. The database writes and reads the rows;
 * the browser adds the photos of the notes, of the work and of its days. The file names its format
 * by a number, and the app reads the one it writes: a change to what the file holds needs a new
 * number. See docs/saved-gardens.md, "Moving a garden".
 */

import { dataError } from '@/shared/errors/dataError';
import { isBase64 } from '@/shared/files/base64';
import { isObject } from '@/shared/types/isObject';
import { isOneOf } from '@/shared/types/isOneOf';

const GARDEN_FORMAT = 'myco-garden';

// The format this app and its database write, and the only one they read.
const GARDEN_FORMAT_VERSION = 2;

const BYTES_PER_MB = 1_048_576;

const MAX_FILE_MB = 200;

/** The largest file the app makes or reads, in bytes. */
export const MAX_GARDEN_FILE_BYTES = MAX_FILE_MB * BYTES_PER_MB;

// The longest text of a photo: base64 writes the 10 MB storage takes at most in a third more.
const MAX_PHOTO_TEXT_MB = 14;
const MAX_PHOTO_TEXT = MAX_PHOTO_TEXT_MB * BYTES_PER_MB;

const photoTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;

// The lists of the file, one for each kind of row.
const lists = [
  'drafts',
  'draftActivities',
  'records',
  'activities',
  'seedbedEvents',
  'composterReadings',
  'notes',
  'dayPhotos',
  'careMarks',
] as const;

// The lists whose rows may name a photo.
const photographed = [
  'notes',
  'records',
  'activities',
  'dayPhotos',
] as const satisfies readonly (typeof lists)[number][];

type Row = Readonly<Record<string, unknown>>;

/** The rows of a garden as the database exports them. */
export type GardenRows = Readonly<Record<(typeof lists)[number], readonly Row[]>> & {
  readonly format: typeof GARDEN_FORMAT;
  readonly formatVersion: number;
  readonly exportedAt: string;
  readonly garden: Row & { readonly name: string; readonly location: Row };
};

/** A photo inside the file, its bytes as base64 text. */
export type FilePhoto = { readonly type: (typeof photoTypes)[number]; readonly data: string };

/** A garden's file: its rows, and the photos they name. */
export type GardenFile = GardenRows & { readonly photos: Readonly<Record<string, FilePhoto>> };

/** What a file holds, for the person to recognise it. */
export type GardenFileSummary = {
  readonly name: string;
  readonly exportedAt: string;
  readonly drafts: number;
  readonly records: number;
  readonly activities: number;
  readonly notes: number;
  readonly photos: number;
};

// The kinds of catalogue entry a garden may name.
const namedEntryKinds = ['crops', 'cultivars', 'mulches', 'mixtures'] as const;

/** The ids of the catalogue's entries a garden may name. */
export type CatalogueIds = Readonly<Record<(typeof namedEntryKinds)[number], ReadonlySet<string>>>;

/** The rows the database answered an export with; anything else is refused as damaged. */
export function readGardenRows(value: unknown): GardenRows {
  if (!isGardenRows(value)) throw dataError('gardenTransfer.damaged', { kind: 'invalid' });
  return value;
}

/** Reads a chosen file, or says why it cannot be one: another file, one of a newer Myco, or a damaged one. */
export function parseGardenFile(text: string): GardenFile {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    // Cut short or edited, it still begins as a garden's file does.
    throw dataError(
      text.startsWith(`{"format":"${GARDEN_FORMAT}"`) ? 'gardenTransfer.damaged' : 'gardenTransfer.notGarden',
    );
  }
  if (!isObject(value) || value.format !== GARDEN_FORMAT) throw dataError('gardenTransfer.notGarden');
  if (typeof value.formatVersion === 'number' && value.formatVersion > GARDEN_FORMAT_VERSION)
    throw dataError('gardenTransfer.newer');
  const rows = readGardenRows(value);
  if (!holdsPhotos(rows)) throw dataError('gardenTransfer.damaged');
  return rows;
}

/** The file of a garden, as text. The format comes first, so that a file cut short is still known for one. */
export function gardenFileText({ format, formatVersion, ...file }: GardenFile): string {
  return JSON.stringify({ format, formatVersion, ...file });
}

/** The ids of the photos the notes, the records, the activities and the days name. */
export const photosOf = (rows: GardenRows): readonly string[] =>
  photographed.flatMap((list) =>
    // A note names one photo; work names a list.
    rows[list].flatMap(({ photo, photos }) => [photo, ...listed(photos)].filter((id) => typeof id === 'string')),
  );

/** The rows with only the photos in `kept`: a note or work whose photo is gone keeps its words. */
export function withOnlyPhotos<Rows extends GardenRows>(rows: Rows, kept: ReadonlySet<string>): Rows {
  const checked = (row: Row) => ({
    ...row,
    ...(typeof row.photo === 'string' && !kept.has(row.photo) && { photo: null }),
    ...('photos' in row && { photos: listed(row.photos).filter((id) => typeof id === 'string' && kept.has(id)) }),
  });
  return {
    ...rows,
    ...Object.fromEntries(photographed.map((list) => [list, rows[list].map(checked)])),
  };
}

export const summarizeGardenFile = (file: GardenFile): GardenFileSummary => ({
  name: file.garden.name,
  exportedAt: file.exportedAt,
  drafts: file.drafts.length,
  records: file.records.filter((record) => record.deleted_at === null).length,
  activities: file.activities.length,
  notes: file.notes.length,
  photos: photosOf(file).length,
});

/** The names of the crops, mulches and mixtures a garden uses that the catalogue does not have, each once, in order. */
export function missingEntries(rows: GardenRows, known: CatalogueIds): readonly string[] {
  const missing = new Set<string>();
  // The layouts repeat the same few entries: each is looked up once.
  const add = (kind: keyof CatalogueIds, id: unknown, name: unknown) => {
    if (typeof id === 'string' && typeof name === 'string' && !known[kind].has(id)) missing.add(name);
  };
  const addCrop = (crop: Row, id: unknown, name: unknown) => {
    if (typeof id === 'string' && !known.crops.has(id)) add('crops', id, name);
    else if (typeof crop.cultivarId === 'string') add('cultivars', crop.cultivarId, crop.cultivarName ?? name);
  };
  forEachObject(rows, (value, key) => {
    if (key === 'material' && typeof value.cropId === 'string') addCrop(value, value.cropId, value.name);
    else if (key === 'material') add('mulches', value.id, value.name);
    else if (key === 'mixture') add('mixtures', value.id, value.name);
    else if (typeof value.typeVersion === 'number') addCrop(value, value.id, value.name);
  });
  return [...missing].sort((a, b) => a.localeCompare(b));
}

/** The name of a garden's file: letters and digits of the garden's name, and the day. */
export function gardenFileName(name: string, day: string): string {
  const words = name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return `${['myco-garden', ...words, day].join('-')}.json`;
}

function isGardenRows(value: unknown): value is GardenRows {
  return (
    isObject(value) &&
    value.format === GARDEN_FORMAT &&
    value.formatVersion === GARDEN_FORMAT_VERSION &&
    typeof value.exportedAt === 'string' &&
    isObject(value.garden) &&
    typeof value.garden.name === 'string' &&
    isObject(value.garden.location) &&
    lists.every((list) => {
      const rows = value[list];
      return Array.isArray(rows) && rows.every((row) => isObject(row));
    })
  );
}

const listed = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

// Every photo a row names is in the file, of a type and a size storage takes.
function holdsPhotos(rows: GardenRows): rows is GardenFile {
  const photos = 'photos' in rows ? rows.photos : undefined;
  return isObject(photos) && photosOf(rows).every((photo) => isFilePhoto(photos[photo]));
}

function isFilePhoto(value: unknown): value is FilePhoto {
  return (
    isObject(value) &&
    isOneOf(photoTypes, value.type) &&
    typeof value.data === 'string' &&
    value.data.length <= MAX_PHOTO_TEXT &&
    isBase64(value.data)
  );
}

// Calls `visit` with every object inside a value and the name it is kept under.
function forEachObject(value: unknown, visit: (value: Row, key: string) => void, key = ''): void {
  if (Array.isArray(value)) for (const item of value) forEachObject(item, visit, key);
  else if (isObject(value)) {
    visit(value, key);
    for (const [name, inner] of Object.entries(value)) forEachObject(inner, visit, name);
  }
}
