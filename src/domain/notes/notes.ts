/*
 * A garden note and what it can be about: the garden, a bed, an area, a composter, the seedbed
 * or one of its crops. A note keeps the name of its subject, so it still reads once the subject
 * is gone from the layout. The database refuses the same lengths.
 * See docs/saved-gardens.md, "Garden Notes".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedCrop } from '@/domain/seedbed/seedbed';
import type { TranslationKey } from '@/shared/i18n/i18n';

export const noteCategories = ['observation', 'pest', 'growth', 'harvest', 'maintenance'] as const;
export type NoteCategory = (typeof noteCategories)[number];

/** The message that names each category. */
export const noteCategoryLabels = {
  observation: 'notes.observation',
  pest: 'notes.pest',
  growth: 'notes.growth',
  harvest: 'notes.harvest',
  maintenance: 'notes.maintenance',
} as const satisfies Record<NoteCategory, TranslationKey>;

export const noteTargetKinds = ['garden', 'bed', 'area', 'composter', 'seedbed', 'seedbed_crop'] as const;
export type NoteTargetKind = (typeof noteTargetKinds)[number];

/** The message that names each kind of thing a note can be about. */
export const noteTargetKindLabels = {
  garden: 'notes.garden',
  bed: 'notes.bed',
  area: 'notes.area',
  composter: 'notes.composter',
  seedbed: 'notes.seedbed',
  seedbed_crop: 'notes.seedbed_crop',
} as const satisfies Record<NoteTargetKind, TranslationKey>;

export type NoteTarget =
  | { readonly kind: Extract<NoteTargetKind, 'garden' | 'seedbed'> }
  | {
      readonly kind: Extract<NoteTargetKind, 'bed' | 'composter' | 'seedbed_crop'>;
      readonly id: string;
      readonly label: string;
    }
  | {
      readonly kind: 'area';
      readonly id: string;
      readonly bedId: string;
      /** The bed and the area: what a note keeps, and shows once the area is gone. */
      readonly label: string;
      /** The area's name alone. A target read from a saved note has only the label. */
      readonly name?: string;
    };

export const wholeGarden: NoteTarget = { kind: 'garden' };
export const wholeSeedbed: NoteTarget = { kind: 'seedbed' };
export const MAX_NOTE_BODY_LENGTH = 5000;

/** The name of what a note is about, kept with the note. */
export const MAX_NOTE_TARGET_LABEL_LENGTH = 300;

export type Note = {
  readonly id: string;
  readonly version: number;
  readonly target: NoteTarget;
  readonly observedOn: string;
  readonly createdAt: string;
  readonly body: string;
  readonly category: NoteCategory | null;
  readonly photoPath: string | null;
};

export function noteTargetKey(target: NoteTarget): string {
  if (!('id' in target)) return target.kind;
  return JSON.stringify([target.kind, target.kind === 'area' ? target.bedId : null, target.id]);
}

/** The note target of a bed, labelled with its name. */
export function bedNoteTarget(bed: { readonly id: string; readonly name: string }): NoteTarget {
  return { kind: 'bed', id: bed.id, label: bed.name };
}

/** The note target of an area of `bed`, which `name` names: labelled with the bed, then the area. */
export function areaNoteTarget(
  bed: { readonly id: string; readonly name: string },
  area: { readonly id: string },
  name: string,
): NoteTarget {
  return { kind: 'area', id: area.id, bedId: bed.id, label: `${bed.name} › ${name}`, name };
}

export function noteTargets(
  document: Pick<GardenDocument, 'beds' | 'composters'>,
  areaName: (area: PlanArea) => string,
  seedbed: {
    events: readonly SeedbedEvent[];
    today: string;
    plantName: (crop: SeedbedCrop) => string;
  },
): NoteTarget[] {
  return [
    wholeGarden,
    wholeSeedbed,
    ...remainingInSeedbed(seedbed.events, seedbed.today).map((group) => ({
      kind: 'seedbed_crop' as const,
      id: group.key,
      label: seedbed.plantName(group.crop),
    })),
    ...document.beds.flatMap<NoteTarget>((bed) => {
      const areaTargets = (bed.areaPlan?.areas ?? []).map((area) => areaNoteTarget(bed, area, areaName(area)));
      return [bedNoteTarget(bed), ...areaTargets];
    }),
    ...(document.composters ?? []).map((composter) => ({
      kind: 'composter' as const,
      id: composter.id,
      label: composter.name,
    })),
  ];
}
