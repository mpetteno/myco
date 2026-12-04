import { useI18n } from '../../shared/i18n/I18nProvider';
import { validateAreaPlan } from '../area-editor/areaPlan';
import { resizeBedContents } from '../beds/resizeBedContents';
import { useUndoState } from '../../shared/hooks/useUndoState';
import { bedsOverlap, findFreePosition, isInsideGarden } from '../beds/bed';
import type { Bed, BedBounds, BedDetails, BedCopy, BedPlans } from '../beds/bed';
import { getBedMovePosition } from '../beds/bedMovement';
import type { BedPosition } from '../beds/bedMovement';
import { canResizeBed } from '../beds/bedResize';
import { getPastedBed } from '../beds/bedOperations';
import type { GardenDimensions } from './garden';
import type { GardenDocument } from '../gardens/gardenDocument';
import { previewPlanting } from '../planting/plantingGeometry';
import { validateMulchPlan } from '../mulch/mulchPlan';
import { emptySeedbed } from '../seedbed/seedbed';
import type { DraftSeedbed } from '../seedbed/seedbed';

export function useGardenLayout(initial: GardenDocument, onChange: (document: GardenDocument) => void) {
  const { t } = useI18n();
  const edits = useUndoState(initial);
  const document = edits.value, snapshot = edits.current;

  function commit(next: GardenDocument) {
    if (edits.setValue(next)) onChange(next);
  }
  function setBeds(beds: Bed[]) { commit({ ...snapshot.current, beds }); }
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
    const current = beds.find((bed) => bed.id === bedId);

    if (current) {
      const resized = resizeBedContents(current, { ...current, ...details }, t);
      if (resized.error) return resized.error;
      const updated = { ...resized.bed, name: details.name };
      if (!isInsideGarden(updated, dimensions)) return t('editor.bedOutside');
      if (beds.some((bed) => bed.id !== bedId && bedsOverlap(updated, bed))) {
        return t('editor.bedOverlap');
      }
      setBeds(beds.map((bed) => bed.id === bedId ? updated : bed));
    } else {
      const position = findFreePosition(details, dimensions, beds);
      if (!position) return t('editor.noBedSpace');
      const id = nextId();
      setBeds([...beds, { ...details, ...position, id }]);
      onCreated?.(id);
    }
    return null;
  }

  function moveBed(bedId: string, proposed: BedPosition) {
    const { dimensions, beds } = snapshot.current;
    // Validate against current state again when committing, including other drags.
    setBeds(beds.map((bed) => {
      if (bed.id !== bedId) return bed;
      const position = getBedMovePosition(bed, proposed, dimensions, beds);
      return { ...bed, ...(position ?? { xCm: bed.xCm, yCm: bed.yCm }) };
    }));
  }

  function resizeBed(bedId: string, bounds: BedBounds) {
    const { dimensions, beds } = snapshot.current;
    setBeds(beds.map((bed) => {
      if (bed.id !== bedId) return bed;
      const resized = resizeBedContents(bed, { xCm: bounds.xCm, yCm: bounds.yCm, widthCm: bounds.widthCm, lengthCm: bounds.lengthCm });
      return !resized.error && canResizeBed(resized.bed, dimensions, beds) ? resized.bed : bed;
    }));
  }
  function positionBed(bedId: string, position: BedPosition): string | null {
    const { beds, dimensions } = snapshot.current;
    const bed = beds.find((item) => item.id === bedId);
    if (!bed) return t('editor.selectBedFirst');
    const next = getBedMovePosition(bed, position, dimensions, beds);
    if (!next || next.xCm !== position.xCm || next.yCm !== position.yCm) return t('editor.positionBlocked');
    setBeds(beds.map((item) => item.id === bedId ? { ...item, ...next } : item));
    return null;
  }

  function pasteBed(copied: BedCopy): Bed | null {
    const { dimensions, beds } = snapshot.current;
    const pasted = getPastedBed(copied, dimensions, beds, nextId());
    if (!pasted) return null;
    setBeds([...beds, pasted]);
    return pasted;
  }

  function deleteBed(bedId: string) {
    setBeds(snapshot.current.beds.filter((bed) => bed.id !== bedId));
  }

  function renameGarden(name: string): string | null {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 100) return t('editor.gardenNameInvalid');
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
    if (plans.plantingPlan) {
      const preview = previewPlanting(plans.plantingPlan, bed, undefined, t);
      if (preview.error) return preview.error;
      if (preview.points.length === 0) return t('editor.noPlantsFit');
    }
    if (plans.mulchPlan) {
      const error = validateMulchPlan(plans.mulchPlan, bed, t);
      if (error) return error;
    }
    setBeds(snapshot.current.beds.map((item) => {
      if (item.id !== bedId) return item;
      const { areaPlan: previousAreas, plantingPlan: previous, mulchPlan: previousMulch, ...details } = item;
      if (plans.areaPlan) return { ...details, areaPlan: plans.areaPlan };
      return { ...details, ...(plans.plantingPlan ? { plantingPlan: plans.plantingPlan } : {}),
        ...(plans.mulchPlan ? { mulchPlan: plans.mulchPlan } : {}) };
    }));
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
  return { ...document, adopt: edits.reset, undo, redo, canUndo: edits.canUndo, canRedo: edits.canRedo, applyDimensions, saveBed, moveBed, positionBed, resizeBed, pasteBed, deleteBed, renameGarden, saveBedPlan, updateSeedbed };
}
