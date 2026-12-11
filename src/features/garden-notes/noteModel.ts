import { recordedAreas } from '../area-editor/recordedAreas';
import type { GardenDocument } from '../gardens/gardenDocument';
import type { PlanArea } from '../area-editor/areaPlan';

export const noteCategories = ['observation', 'pest', 'growth', 'harvest', 'maintenance'] as const;
export type NoteCategory = typeof noteCategories[number];
export const noteTargetKinds = ['garden', 'bed', 'area', 'composter'] as const;
export type NoteTargetKind = typeof noteTargetKinds[number];
export type NoteTarget = { kind: 'garden' }
  | { kind: 'bed' | 'composter'; id: string; label: string }
  | { kind: 'area'; id: string; bedId: string; label: string };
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
  if (target.kind === 'garden') return 'garden';
  return JSON.stringify([target.kind, target.kind === 'area' ? target.bedId : null, target.id]);
}

export function noteTargets(document: Pick<GardenDocument, 'beds' | 'composters'>, areaName: (area: PlanArea) => string): NoteTarget[] {
  return [
    wholeGarden,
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
