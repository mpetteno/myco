/* The bed or activity a phone detail screen shows, the notes reached from it, and the name of the screen shown. */

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { NoteTarget } from '@/domain/notes/notes';
import type { PhoneDetail, PhoneNoteView, PhoneTab } from '@/features/garden-workspace/types/phoneWorkspace';
import type { NotesOpening } from '@/features/notes/types/gardenNotes';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

/** The bed or the activity a detail screen names, when it still exists. */
export type DetailSubject = { readonly bed?: Bed; readonly entry?: CalendarEntry };

type Bed = SavedGarden['beds'][number];

const tabTitles = {
  recap: 'workspace.actualState',
  activities: 'phone.activities',
  notes: 'notes.title',
} as const satisfies Record<PhoneTab, TranslationKey>;

/** The bed or the activity a detail screen names, when it still exists. */
export function detailSubject(
  detail: PhoneDetail | undefined,
  garden: SavedGarden,
  entries: readonly CalendarEntry[],
): DetailSubject {
  const bed = detail && 'bedId' in detail ? garden.beds.find((item) => item.id === detail.bedId) : undefined;
  const entry = detail && 'activityId' in detail ? entries.find((item) => item.id === detail.activityId) : undefined;
  return { bed, entry };
}

/** The place an activity's new note is about: its area, or else its bed. */
export function activityTarget(entry: CalendarEntry, targets: readonly NoteTarget[]): NoteTarget | undefined {
  return (
    targets.find(
      (target) => target.kind === 'area' && target.id === entry.activity?.areaId && target.bedId === entry.bedId,
    ) || targets.find((target) => target.kind === 'bed' && target.id === entry.bedId)
  );
}

/** The back label of notes opened over a bed or over the recap; an activity's notes keep their own. */
export function notesBackLabel(
  bed: Bed | undefined,
  detail: PhoneDetail | undefined,
  t: Translator,
): string | undefined {
  if (bed) return t('editor.backBed');
  if (!detail) return t('phone.backToRecap');
  return undefined;
}

/** What the browser's tab calls the phone's screen: the notes over it, the bed or activity open, or its own tab. */
export function phoneTitle(
  shown: { tab: PhoneTab; detail: PhoneDetail | undefined; noteView: PhoneNoteView | undefined },
  { bed, entry }: DetailSubject,
  t: Translator,
): string {
  if (shown.noteView) return t('notes.title');
  if (shown.detail) return bed?.name ?? entry?.title ?? t('phone.activities');
  return t(tabTitles[shown.tab]);
}

/** Where the notes open for what a phone asked: a new note on the place, or the notes of it. */
export function noteOpening(view: PhoneNoteView, backLabel: string | undefined): NotesOpening {
  return {
    startInForm: view.mode === 'create',
    defaultTarget: view.target,
    target: view.mode === 'view' ? view.target : undefined,
    backLabel,
  };
}
