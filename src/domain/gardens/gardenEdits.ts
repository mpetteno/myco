/*
 * The edits of a garden document, as one pure function: each change is checked against the
 * document it is made on and gives the new document, with the id of a bed or composter it
 * added, or the message of why it is refused, worded where it is shown. A drag that may not go
 * anywhere gives the same document back. A change to the beds also puts the areas of each in the
 * order of the drawing, which numbers them, drops the seedbed links to a
 * bed, area or crop that is gone, and links each crop added to a row area, which is transplanted
 * until the plan or the bed editor says that it is sown in place. See docs/planting.md, "Lay out the garden".
 */

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { bedInPlace } from '@/domain/layout/areaOrder';
import { validateAreaPlan } from '@/domain/layout/areaPlanValidation';
import { findFreePosition } from '@/domain/layout/bed';
import type { Bed, BedCopy, BedDetails, BedPlanSave, LayoutFootprint } from '@/domain/layout/bed';
import { pastedBed } from '@/domain/layout/bedClipboard';
import { bedMovePosition } from '@/domain/layout/bedMovement';
import { fitsWhereItStands } from '@/domain/layout/bedResize';
import { composterBounds, composterMovePosition, saveComposterInLayout } from '@/domain/layout/composter';
import type { ComposterDetails } from '@/domain/layout/composter';
import type { SizeCm } from '@/domain/layout/garden';
import type { RectCm, PointCm } from '@/domain/layout/geometry';
import { contains, overlaps } from '@/domain/layout/geometry';
import { resizeBedContents } from '@/domain/layout/resizeBedContents';
import { withCropMethod } from '@/domain/seedbed/cropMethods';
import { withoutStaleLinks, withTransplantLinks } from '@/domain/seedbed/seedbed';
import type { Establishment } from '@/domain/seedbed/seedbed';
import type { Message, Translator } from '@/shared/i18n/i18n';

/** One change to a garden document. */
export type GardenChange =
  | { readonly kind: 'dimensions'; readonly dimensions: SizeCm }
  // Without `bedId`, or with one no bed has, a new bed in a free place.
  | { readonly kind: 'bed-saved'; readonly details: BedDetails; readonly bedId?: string }
  // A drag: the bed goes as close to the proposed place as it may.
  | { readonly kind: 'bed-moved'; readonly bedId: string; readonly proposed: PointCm }
  // A place typed in: the bed goes exactly there, or nowhere.
  | { readonly kind: 'bed-positioned'; readonly bedId: string; readonly position: PointCm }
  | { readonly kind: 'bed-resized'; readonly bedId: string; readonly bounds: RectCm }
  | { readonly kind: 'bed-pasted'; readonly copied: BedCopy }
  | { readonly kind: 'bed-renamed'; readonly bedId: string; readonly name: string }
  | { readonly kind: 'bed-deleted'; readonly bedId: string }
  | { readonly kind: 'renamed'; readonly name: string }
  // A bed's plan; with a size, the bed takes it in the same change.
  | {
      readonly kind: 'bed-planned';
      readonly bedId: string;
      readonly plans: BedPlanSave;
      readonly size?: SizeCm;
    }
  // Without `id`, a new composter in a free place.
  // Crops of a row area switched between transplanting and sowing in place.
  | { readonly kind: 'crops-established'; readonly choice: Establishment }
  | { readonly kind: 'composter-saved'; readonly details: ComposterDetails; readonly id?: string }
  | { readonly kind: 'composter-moved'; readonly id: string; readonly proposed: PointCm }
  | { readonly kind: 'composter-deleted'; readonly id: string };

/** The document a change gives, with the id of what it added; or why it is refused. */
export type GardenEditResult =
  | { readonly document: GardenDocument; readonly id?: string }
  | { readonly error: Message };

/** What an edit needs besides the document: the reader's words and the next new id. */
export type GardenEditContext = {
  readonly newId: () => string;
  /** Names a pasted bed's copy in the reader's language; English when left out. */
  readonly t?: Translator;
};

/** The document after one change, or why the change is refused. */
export function editGarden(
  document: GardenDocument,
  change: GardenChange,
  context: GardenEditContext,
): GardenEditResult {
  switch (change.kind) {
    case 'dimensions':
      return withDimensions(document, change.dimensions);
    case 'bed-saved':
      return withBedSaved(document, change.details, change.bedId, context);
    case 'bed-moved':
      return withBeds(document, movedBeds(document, change.bedId, change.proposed));
    case 'bed-positioned':
      return withBedPositioned(document, change.bedId, change.position);
    case 'bed-resized':
      return withBeds(document, resizedBeds(document, change.bedId, change.bounds));
    case 'bed-pasted':
      return withBedPasted(document, change.copied, context);
    case 'bed-renamed':
      return withBeds(
        document,
        document.beds.map((bed) => (bed.id === change.bedId ? { ...bed, name: change.name } : bed)),
      );
    case 'bed-deleted':
      return withBeds(
        document,
        document.beds.filter((bed) => bed.id !== change.bedId),
      );
    case 'renamed':
      return withName(document, change.name);
    case 'bed-planned':
      return withBedPlan(document, change);
    case 'crops-established':
      return { document: withCropMethod(document, change.choice) };
    case 'composter-saved':
      return withComposterSaved(document, change.details, change.id, context);
    case 'composter-moved':
      return withComposterMoved(document, change.id, change.proposed);
    case 'composter-deleted':
      return {
        document: { ...document, composters: document.composters?.filter((composter) => composter.id !== change.id) },
      };
  }
}

// The beds and composters a bed may not overlap.
function obstacles({ beds, composters }: GardenDocument): LayoutFootprint[] {
  return [...beds, ...(composters ?? []).map(composterBounds)];
}

// A change to the beds: their areas are numbered by where they are now, and what it removed takes
// its seedbed links with it.
function withBeds(document: GardenDocument, changed: readonly Bed[]): GardenEditResult {
  const beds = changed.map(bedInPlace);
  if (beds.length === document.beds.length && beds.every((bed, index) => bed === document.beds[index]))
    return { document };
  return { document: withTransplantLinks(withoutStaleLinks({ ...document, beds }), document.beds) };
}

function withDimensions(document: GardenDocument, dimensions: SizeCm): GardenEditResult {
  if (document.beds.some((bed) => !contains(dimensions, bed))) return { error: { key: 'editor.outsideGarden' } };
  return { document: { ...document, dimensions } };
}

function withBedAdded(document: GardenDocument, details: BedDetails, { newId }: GardenEditContext): GardenEditResult {
  const position = findFreePosition(details, document.dimensions, obstacles(document));
  if (!position) return { error: { key: 'editor.noBedSpace' } };
  const id = newId();
  const result = withBeds(document, [...document.beds, { ...details, ...position, id }]);
  return { ...result, id };
}

function withBedSaved(
  document: GardenDocument,
  details: BedDetails,
  bedId: string | undefined,
  context: GardenEditContext,
): GardenEditResult {
  const current = document.beds.find((bed) => bed.id === bedId);
  if (!current) return withBedAdded(document, details, context);
  const resized = resizeBedContents(current, { ...current, ...details });
  if (resized.error) return { error: resized.error };
  const updated = { ...resized.bed, name: details.name };
  const problem = bedPlacementError(document, updated);
  if (problem) return { error: problem };
  return withBeds(
    document,
    document.beds.map((bed) => (bed.id === current.id ? updated : bed)),
  );
}

function withBedPositioned(document: GardenDocument, bedId: string, position: PointCm): GardenEditResult {
  const bed = document.beds.find((item) => item.id === bedId);
  if (!bed) return { error: { key: 'editor.selectBedFirst' } };
  const next = bedMovePosition(bed, position, document.dimensions, obstacles(document));
  if (!next || next.xCm !== position.xCm || next.yCm !== position.yCm)
    return { error: { key: 'editor.positionBlocked' } };
  return withBeds(
    document,
    document.beds.map((item) => (item.id === bedId ? { ...item, ...next } : item)),
  );
}

function withBedPasted(document: GardenDocument, copied: BedCopy, { t, newId }: GardenEditContext): GardenEditResult {
  const id = newId();
  const pasted = pastedBed(copied, document.dimensions, document.beds, { id, obstacles: obstacles(document), t });
  if (!pasted) return { error: { key: 'editor.noBedSpace' } };
  return { ...withBeds(document, [...document.beds, pasted]), id };
}

function withName(document: GardenDocument, name: string): GardenEditResult {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MAX_NAME_LENGTH) return { error: { key: 'editor.gardenNameInvalid' } };
  return { document: { ...document, name: trimmed } };
}

function withBedPlan(
  document: GardenDocument,
  { bedId, plans, size }: Extract<GardenChange, { kind: 'bed-planned' }>,
): GardenEditResult {
  const current = document.beds.find((item) => item.id === bedId);
  if (!current) return { error: { key: 'editor.selectBedFirst' } };
  const bed = size ? { ...current, ...size } : current;
  const problem = (size ? bedPlacementError(document, bed) : null) ?? validateAreaPlan(plans.areaPlan, bed);
  if (problem) return { error: problem };
  return withBeds(
    document,
    document.beds.map((item) => (item.id === bedId ? { ...bed, areaPlan: plans.areaPlan } : item)),
  );
}

function withComposterSaved(
  document: GardenDocument,
  details: ComposterDetails,
  id: string | undefined,
  { newId }: GardenEditContext,
): GardenEditResult {
  const composterId = id ?? newId();
  const result = saveComposterInLayout(document, details, { id: composterId, editing: id !== undefined });
  if (result.error !== undefined) return { error: result.error };
  return { document: { ...document, composters: result.composters }, id: id ? undefined : composterId };
}

function withComposterMoved(document: GardenDocument, id: string, proposed: PointCm): GardenEditResult {
  const { composters = [] } = document;
  const composter = composters.find((item) => item.id === id);
  if (!composter) return { document };
  const position = composterMovePosition(composterBounds(composter), proposed, obstacles(document));
  if (!position || (position.xCm === composter.xCm && position.yCm === composter.yCm)) return { document };
  return {
    document: { ...document, composters: composters.map((item) => (item.id === id ? { ...item, ...position } : item)) },
  };
}

// The beds with one moved as close to the proposed position as it may go; a bed that may not
// move is the same bed, so the document stays the same.
function movedBeds(document: GardenDocument, bedId: string, proposed: PointCm): Bed[] {
  const occupied = obstacles(document);
  return document.beds.map((bed) => {
    if (bed.id !== bedId) return bed;
    const position = bedMovePosition(bed, proposed, document.dimensions, occupied);
    if (!position || (position.xCm === bed.xCm && position.yCm === bed.yCm)) return bed;
    return { ...bed, ...position };
  });
}

// The beds with one resized to the bounds, or left as it was if its contents or neighbours forbid it.
function resizedBeds(document: GardenDocument, bedId: string, bounds: RectCm): Bed[] {
  const occupied = obstacles(document);
  return document.beds.map((bed) => {
    if (bed.id !== bedId) return bed;
    const { xCm, yCm, widthCm, lengthCm } = bounds;
    const resized = resizeBedContents(bed, { xCm, yCm, widthCm, lengthCm });
    return !resized.error && fitsWhereItStands(resized.bed, document.dimensions, occupied) ? resized.bed : bed;
  });
}

// Why a bed with a new size cannot stand where it is in the garden, or null.
function bedPlacementError(document: GardenDocument, bed: Bed): Message | null {
  if (!contains(document.dimensions, bed)) return { key: 'editor.bedOutside' };
  if (document.beds.some((item) => item.id !== bed.id && overlaps(bed, item))) return { key: 'editor.bedOverlap' };
  if (obstacles(document).some((item) => item.id !== bed.id && overlaps(bed, item)))
    return { key: 'composter.overlap' };
  return null;
}
