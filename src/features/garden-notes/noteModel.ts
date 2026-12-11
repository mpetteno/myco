import { remainingInSeedbed } from '../seedbed/recordedSeedbed';
import type { SeedbedEvent } from '../seedbed/recordedSeedbed';
import type { SeedbedPlant } from '../seedbed/seedbed';
import { recordedAreas } from '../area-editor/recordedAreas';
import type { GardenDocument } from '../gardens/gardenDocument';
import type { PlanArea } from '../area-editor/areaPlan';

export const noteCategories = ['observation', 'pest', 'growth', 'harvest', 'maintenance'] as const;
export type NoteCategory = typeof noteCategories[number];
export const noteTargetKinds = ['garden', 'bed', 'area', 'composter', 'seedbed', 'seedbed_crop'] as const;
export type NoteTargetKind = typeof noteTargetKinds[number];
export type NoteTarget = { kind: 'garden' | 'seedbed' }
  | { kind: 'bed' | 'composter' | 'seedbed_crop'; id: string; label: string }
  | { kind: 'area'; id: string; bedId: string; label: string };
export type OpenItemNotes = (target: NoteTarget, mode?: 'new') => void;
export const wholeGarden: NoteTarget = { kind: 'garden' };
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
export const maxImageBytes = 10 * 1024 * 1024;
export const maxNoteLength = 5000;

export type Note = {
  id: string;
  revision: number;
  target: NoteTarget;
  date: string;
  createdAt: string;
  body: string;
  category: NoteCategory | null;
  imagePath: string | null;
};

export function targetKey(target: NoteTarget) {
  if (!('id' in target)) return target.kind;
  return JSON.stringify([target.kind, target.kind === 'area' ? target.bedId : null, target.id]);
}

export function noteTargets(document: Pick<GardenDocument, 'beds' | 'composters'>, areaName: (area: PlanArea) => string, seedbed: {
  events: SeedbedEvent[]; today: string; plantName: (plant: SeedbedPlant) => string;
}): NoteTarget[] {
  return [
    wholeGarden,
    { kind: 'seedbed' },
    ...remainingInSeedbed(seedbed.events, seedbed.today).map(group => ({
      kind: 'seedbed_crop' as const, id: group.key, label: seedbed.plantName(group.plant),
    })),
    ...document.beds.flatMap<NoteTarget>(bed => {
      const areaTargets = new Map<string, NoteTarget>();
      for (const area of [...recordedAreas(bed, false), ...recordedAreas(bed, true)]) {
        if (!areaTargets.has(area.id)) {
          areaTargets.set(area.id, { kind: 'area', id: area.id, bedId: bed.id, label: `${bed.name} › ${areaName(area)}` });
        }
      }
      return [{ kind: 'bed', id: bed.id, label: bed.name }, ...areaTargets.values()];
    }),
    ...(document.composters ?? []).map(bin => ({ kind: 'composter' as const, id: bin.id, label: bin.name })),
  ];
}
