/*
 * The garden document while it is laid out, with its Undo history. Every change to the size,
 * beds, bed plans, seedbed and composters is checked against the latest document, and only a
 * document that really changed goes to onChange, the caller's save. A refused change returns
 * its reason; a refused drag changes nothing. See docs/planting.md, "Lay out the garden".
 */

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { validateAreaPlan } from '@/domain/layout/areaPlanValidation';
import { bedsOverlap, findFreePosition, isInsideGarden } from '@/domain/layout/bed';
import type { Bed, BedBounds, BedDetails, BedCopy, BedPlans } from '@/domain/layout/bed';
import { getBedMovePosition } from '@/domain/layout/bedMovement';
import type { BedPosition } from '@/domain/layout/bedMovement';
import { getPastedBed } from '@/domain/layout/bedOperations';
import { canResizeBed } from '@/domain/layout/bedResize';
import { composterBounds, getComposterMovePosition, saveComposterInLayout } from '@/domain/layout/composter';
import type { ComposterDetails } from '@/domain/layout/composter';
import type { GardenDimensions } from '@/domain/layout/garden';
import { resizeBedContents } from '@/domain/layout/resizeBedContents';
import { emptySeedbed } from '@/domain/seedbed/seedbed';
import type { DraftSeedbed } from '@/domain/seedbed/seedbed';
import { useUndoState } from '@/shared/hooks/useUndoState';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The garden being laid out and every change that can be made to it. A change that is refused
 * returns the reason, in the reader's language. */
export type GardenLayout = GardenDocument & {
  adopt: (next: GardenDocument) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  applyDimensions: (next: GardenDimensions) => string | null;
  saveBed: (details: BedDetails, bedId?: string, onCreated?: (id: string) => void) => string | null;
  moveBed: (bedId: string, proposed: BedPosition) => void;
  positionBed: (bedId: string, position: BedPosition) => string | null;
  resizeBed: (bedId: string, bounds: BedBounds) => void;
  pasteBed: (copied: BedCopy) => Bed | null;
  deleteBed: (bedId: string) => void;
  renameGarden: (name: string) => string | null;
  saveBedPlan: (bedId: string, plans: BedPlans) => string | null;
  updateSeedbed: (update: (seedbed: DraftSeedbed) => DraftSeedbed) => void;
  saveComposter: (details: ComposterDetails, id?: string, onCreated?: (id: string) => void) => string | null;
  moveComposter: (id: string, proposed: BedPosition) => void;
  deleteComposter: (id: string) => void;
};

export function useGardenLayout(initial: GardenDocument, onChange: (document: GardenDocument) => void): GardenLayout {
  const { t } = useI18n();
  const edits = useUndoState(initial);
  const document = edits.value,
    snapshot = edits.current;

  function commit(next: GardenDocument) {
    if (edits.setValue(next)) onChange(next);
  }
  function setBeds(beds: readonly Bed[]) {
    commit({ ...snapshot.current, beds });
  }
  function updateSeedbed(update: (seedbed: DraftSeedbed) => DraftSeedbed) {
    const previous = snapshot.current.seedbed ?? emptySeedbed;
    const seedbed = update(previous);
    if (seedbed !== previous) commit({ ...snapshot.current, seedbed });
  }
  function nextId() {
    return crypto.randomUUID();
  }

  function applyDimensions(next: GardenDimensions): string | null {
    if (snapshot.current.beds.some((bed) => !isInsideGarden(bed, next))) {
      return t('editor.outsideGarden');
    }
    commit({ ...snapshot.current, dimensions: next });
    return null;
  }

  function saveBed(details: BedDetails, bedId?: string, onCreated?: (id: string) => void): string | null {
    const { dimensions, beds } = snapshot.current;
    const occupied = obstacles(snapshot.current);
    const current = beds.find((bed) => bed.id === bedId);

    if (current) {
      const resized = resizeBedContents(current, { ...current, ...details }, t);
      if (resized.error) return resized.error;
      const updated = { ...resized.bed, name: details.name };
      if (!isInsideGarden(updated, dimensions)) return t('editor.bedOutside');
      if (beds.some((bed) => bed.id !== bedId && bedsOverlap(updated, bed))) return t('editor.bedOverlap');
      if (occupied.some((item) => item.id !== bedId && bedsOverlap(updated, item))) return t('composter.overlap');
      setBeds(beds.map((bed) => (bed.id === bedId ? updated : bed)));
    } else {
      const position = findFreePosition(details, dimensions, occupied);
      if (!position) return t('editor.noBedSpace');
      const id = nextId();
      setBeds([...beds, { ...details, ...position, id }]);
      onCreated?.(id);
    }
    return null;
  }

  function moveBed(bedId: string, proposed: BedPosition) {
    const { dimensions, beds } = snapshot.current;
    const occupied = obstacles(snapshot.current);
    // Validate against current state again when committing, including other drags.
    setBeds(
      beds.map((bed) => {
        if (bed.id !== bedId) return bed;
        const position = getBedMovePosition(bed, proposed, dimensions, occupied);
        return { ...bed, ...(position ?? { xCm: bed.xCm, yCm: bed.yCm }) };
      }),
    );
  }

  function resizeBed(bedId: string, bounds: BedBounds) {
    const { dimensions, beds } = snapshot.current;
    const occupied = obstacles(snapshot.current);
    setBeds(
      beds.map((bed) => {
        if (bed.id !== bedId) return bed;
        const resized = resizeBedContents(bed, {
          xCm: bounds.xCm,
          yCm: bounds.yCm,
          widthCm: bounds.widthCm,
          lengthCm: bounds.lengthCm,
        });
        return !resized.error && canResizeBed(resized.bed, dimensions, occupied) ? resized.bed : bed;
      }),
    );
  }
  function positionBed(bedId: string, position: BedPosition): string | null {
    const { beds, dimensions } = snapshot.current;
    const bed = beds.find((item) => item.id === bedId);
    if (!bed) return t('editor.selectBedFirst');
    const next = getBedMovePosition(bed, position, dimensions, obstacles(snapshot.current));
    if (!next || next.xCm !== position.xCm || next.yCm !== position.yCm) return t('editor.positionBlocked');
    setBeds(beds.map((item) => (item.id === bedId ? { ...item, ...next } : item)));
    return null;
  }

  function pasteBed(copied: BedCopy): Bed | null {
    const { dimensions, beds } = snapshot.current;
    const pasted = getPastedBed(copied, dimensions, beds, { id: nextId(), obstacles: obstacles(snapshot.current) });
    if (!pasted) return null;
    setBeds([...beds, pasted]);
    return pasted;
  }

  function deleteBed(bedId: string) {
    setBeds(snapshot.current.beds.filter((bed) => bed.id !== bedId));
  }

  function saveComposter(details: ComposterDetails, id?: string, onCreated?: (id: string) => void): string | null {
    const binId = id ?? nextId();
    const result = saveComposterInLayout(snapshot.current, details, { id: binId, editing: id !== undefined }, t);
    if (result.error !== undefined) return result.error;
    commit({ ...snapshot.current, composters: result.composters });
    if (!id) onCreated?.(binId);
    return null;
  }

  function moveComposter(id: string, proposed: BedPosition) {
    const { composters = [] } = snapshot.current;
    const bin = composters.find((item) => item.id === id);
    if (!bin) return;
    const position = getComposterMovePosition(composterBounds(bin), proposed, obstacles(snapshot.current));
    if (!position || (position.xCm === bin.xCm && position.yCm === bin.yCm)) return;
    commit({
      ...snapshot.current,
      composters: composters.map((item) => (item.id === id ? { ...item, ...position } : item)),
    });
  }

  function deleteComposter(id: string) {
    commit({ ...snapshot.current, composters: snapshot.current.composters?.filter((bin) => bin.id !== id) });
  }

  function renameGarden(name: string): string | null {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > MAX_NAME_LENGTH) return t('editor.gardenNameInvalid');
    commit({ ...snapshot.current, name: trimmed });
    return null;
  }

  function saveBedPlan(bedId: string, plans: BedPlans): string | null {
    const bed = snapshot.current.beds.find((item) => item.id === bedId);
    if (!bed) return t('editor.selectBedFirst');
    if (plans.areaPlan) {
      const invalid = validateAreaPlan(plans.areaPlan, bed, t);
      if (invalid) return invalid;
    }
    setBeds(
      snapshot.current.beds.map((item) => {
        if (item.id !== bedId) return item;
        const { areaPlan: previousAreas, ...details } = item;
        return plans.areaPlan ? { ...details, areaPlan: plans.areaPlan } : details;
      }),
    );
    return null;
  }

  function undo() {
    const next = edits.undo();
    if (next) onChange(next);
  }
  function redo() {
    const next = edits.redo();
    if (next) onChange(next);
  }
  return {
    ...document,
    adopt: edits.reset,
    undo,
    redo,
    canUndo: edits.canUndo,
    canRedo: edits.canRedo,
    applyDimensions,
    saveBed,
    moveBed,
    positionBed,
    resizeBed,
    pasteBed,
    deleteBed,
    renameGarden,
    saveBedPlan,
    updateSeedbed,
    saveComposter,
    moveComposter,
    deleteComposter,
  };
}

function obstacles({ beds, composters }: GardenDocument) {
  return [...beds, ...(composters ?? []).map(composterBounds)];
}
