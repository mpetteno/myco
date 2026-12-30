/*
 * The words, ways back and controls of the workspace header: the line under its title for each
 * screen, the label of its back button on a phone, the notes a screen opens on, and what each
 * control does on the screen under the header.
 */

import { withAreaNumbers } from '@/domain/activities/areaMark';
import { wholeSeedbed } from '@/domain/notes/notes';
import type { NoteTarget } from '@/domain/notes/notes';
import type { HeaderControls, HeaderData, HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import type { EditorHeaderContext } from '@/features/layout-editor/garden/types/editorHeader';
import type { I18n, Translator } from '@/shared/i18n/i18n';
import { formatDay, formatInstantDay } from '@/shared/units/days';

/** The header's title: the screen's own, the correction's, the open draft's, else the garden's name. */
export function headerTitle(data: HeaderData, context: EditorHeaderContext): string {
  const corrected = data.correction?.record;
  return (
    context.title ??
    (corrected && withAreaNumbers(corrected.title, corrected.areaNumbers)) ??
    (data.page === 'drafts' && !data.draftListShown ? data.draft?.title : undefined) ??
    data.gardenName
  );
}

/** The line under the header's title: the draft, the correction, the drafts page or the day shown. */
export function headerSubtitle(
  data: HeaderData,
  context: EditorHeaderContext,
  { t, locale }: I18n,
): string | undefined {
  const { draft, correction, gardenName, shownState, draftListShown } = data;
  const activeDraft = data.page === 'drafts' && !correction && !draftListShown && !context.back ? draft : undefined;
  if (activeDraft) return t('draft.header', { date: formatInstantDay(activeDraft.createdAt, locale) });
  if (correction) return t('record.correcting', { date: formatDay(correction.record.date, locale) });
  if (data.page === 'drafts') {
    if (draftListShown) return data.phoneBedEdit?.name;
    return draft && context.title ? `${gardenName} · ${draft.title}` : gardenName;
  }
  const date = formatDay(shownState.date, locale);
  if (shownState.kind === 'planned') {
    const { title, areaNumbers } = shownState.activity;
    return `${t('activity.plannedOn', { date })} · ${withAreaNumbers(title, areaNumbers)}`;
  }
  return t(shownState.date === data.today ? 'workspace.current' : 'workspace.past', { date });
}

/** On a phone's drafts page, the back button says where it returns: the draft, the bed's recap or the recap. */
export function draftsBackLabel(data: HeaderData, t: Translator): string | undefined {
  if (!data.phoneLayout || data.page !== 'drafts') return undefined;
  if (data.acting) return t('draft.back');
  return t(data.phoneBedEdit ? 'phone.backToBedRecap' : 'phone.backToRecap');
}

/** Where the header's back button goes: the screen's own way back, else out of the draft or to the gardens. */
export function headerBack({ data, commands }: HeaderPage, back: (() => void) | undefined): () => void {
  if (back)
    return () => {
      if (data.page === 'actualState') back();
      else commands.whenLeaveAllowed(back);
    };
  return data.phoneLayout && data.page === 'drafts' ? commands.backFromPhoneDraft : commands.chooseGardens;
}

/** What each control of the header does on the screen under it; `showsDraftList` is the list of drafts, where a draft's own controls have no place. */
export function headerControls(
  { data, commands }: HeaderPage,
  context: EditorHeaderContext,
  { showsDraftList, t }: { readonly showsDraftList: boolean; readonly t: Translator },
): HeaderControls {
  const { page, correction, draft } = data;
  const drafts = page === 'drafts' && !correction;
  const draftControls = drafts && !!draft && !showsDraftList;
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
    onView: !correction && page === 'actualState' ? commands.changeGardenView : undefined,
    viewBusy: page === 'actualState' && data.reading,
    onName: page === 'actualState' ? commands.chooseGardens : undefined,
    onPlan: drafts ? () => commands.beginPlan(context.bedId) : undefined,
    planDisabled: !draft || data.draftListOpen || data.acting,
    onDraftActions: draftControls ? commands.openDraftActions : undefined,
    onChooseDraft: draftControls ? () => commands.openDraftList(context.bedId) : undefined,
    onNotes: correction
      ? undefined
      : () => commands.openNotes({ target: noteScope, defaultTarget: context.noteTarget ?? noteScope }),
    notesDisabled: !data.workLoaded || data.workError || data.reading || data.acting,
    notesReason: data.workError ? t('notes.needWork') : undefined,
    actions: context.actions,
  };
}

// The notes a screen keeps: the seedbed's, or the open bed's when the screen names one.
function headerNoteScope(data: HeaderData, context: EditorHeaderContext): NoteTarget | undefined {
  if (data.page === 'actualState' && data.gardenView === 'seedbed') return wholeSeedbed;
  return context.bedId ? context.noteTarget : undefined;
}
