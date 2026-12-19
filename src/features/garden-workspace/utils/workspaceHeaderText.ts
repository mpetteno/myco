/*
 * The words, ways back and controls of the workspace header: the line under its title for each
 * screen, the label of its back button on a phone, the notes a screen opens on, and what each
 * control does on the screen under the header.
 */

import { formatDraftDate } from '@/domain/activities/gardenTimeline';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { HeaderControls, HeaderData, HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import type { EditorHeaderContext } from '@/features/layout-editor/garden/types/editorHeader';
import type { Translator } from '@/shared/i18n/i18n';

type Language = { readonly t: Translator; readonly locale: string };

/** The header's title: the screen's own, the correction's, the open draft's, else the garden's name. */
export function headerTitle(data: HeaderData, context: EditorHeaderContext, choosingDraft: boolean): string {
  return (
    context.title ??
    data.correction?.event.title ??
    (data.page === 'drafts' && !choosingDraft ? data.draft?.title : undefined) ??
    data.gardenName
  );
}

/** The line under the header's title: the draft, the correction, the drafts page or the inspected day. */
export function headerSubtitle(
  data: HeaderData,
  context: EditorHeaderContext,
  choosingDraft: boolean,
  { t, locale }: Language,
): string | undefined {
  const { draft, correction, gardenName, inspection } = data;
  const activeDraft = data.page === 'drafts' && !correction && !choosingDraft && !context.back ? draft : undefined;
  if (activeDraft)
    return t('workspace.draftHeader', {
      name: activeDraft.title,
      date: formatDraftDate(activeDraft.createdAt, locale),
    });
  if (correction) return t('workspace.correcting', { date: correction.event.date });
  if (data.page === 'drafts') {
    if (choosingDraft) return data.phoneBedEdit?.name;
    return draft && context.title ? `${gardenName} · ${draft.title}` : gardenName;
  }
  if (inspection.kind === 'planned')
    return `${t('timeline.planned', { date: inspection.date })} · ${inspection.task.title}`;
  return t(inspection.date === data.today ? 'workspace.current' : 'workspace.past', { date: inspection.date });
}

/** On a phone's drafts page, the back button says where it returns: the draft, the bed's recap or the recap. */
export function phoneBackLabel(data: HeaderData, t: Translator): string | undefined {
  if (!data.phone || data.page !== 'drafts') return undefined;
  if (data.acting) return t('workspace.backDraft');
  return t(data.phoneBedEdit ? 'phone.backToBedRecap' : 'phone.backToRecap');
}

/** Where the header's back button goes: the screen's own way back, else out of the draft or to the gardens. */
export function headerBack({ data, commands }: HeaderPage, back: (() => void) | undefined): () => void {
  if (back)
    return () => {
      if (data.page === 'inspect') back();
      else commands.request(back);
    };
  return data.phone && data.page === 'drafts' ? commands.backFromPhoneDraft : commands.chooseGardens;
}

/** What each control of the header does on the screen under it; `draftPicker` is the list of drafts, where a draft's own controls have no place. */
export function headerControls(
  { data, commands }: HeaderPage,
  context: EditorHeaderContext,
  draftPicker: boolean,
): HeaderControls {
  const { page, correction, draft } = data;
  const drafts = page === 'drafts' && !correction;
  const draftControls = drafts && !!draft && !draftPicker;
  const noteScope = headerNoteScope(data, context);
  return {
    page,
    onPage: (next) => {
      if (next !== page)
        commands.changePage(
          next,
          context.bedId && context.title ? { id: context.bedId, name: context.title } : undefined,
        );
    },
    view: data.gardenView,
    onView: !correction && page === 'inspect' ? commands.changeGardenView : undefined,
    viewBusy: page === 'inspect' && data.reading,
    onName: page === 'inspect' ? commands.chooseGardens : undefined,
    onPlan: drafts ? () => commands.beginPlan(context.bedId) : undefined,
    planDisabled: !draft || data.chooserOpen || data.acting,
    onDraftActions: draftControls ? commands.openDraftActions : undefined,
    onChooseDraft: draftControls ? () => commands.openDraftPicker(context.bedId) : undefined,
    onNotes: correction
      ? undefined
      : () => commands.openNotes({ target: noteScope, defaultTarget: context.noteTarget ?? noteScope }),
    notesDisabled: !data.workLoaded || data.workError || data.reading || data.acting,
    actions: context.actions,
  };
}

// The notes a screen keeps: the seedbed's, or the open bed's when the screen names one.
function headerNoteScope(data: HeaderData, context: EditorHeaderContext): NoteTarget | undefined {
  if (data.gardenView === 'seedbed') return { kind: 'seedbed' };
  return context.bedId ? context.noteTarget : undefined;
}
