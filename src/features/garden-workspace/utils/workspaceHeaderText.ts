/*
 * The words and ways back of the workspace header: the line under its title for each screen,
 * the label of its back button on a phone, and the notes a screen opens on.
 */

import { formatDraftDate } from '@/domain/activities/gardenTimeline';
import type { NoteTarget } from '@/domain/notes/noteModel';
import { dayKey } from '@/domain/records/gardenHistory';
import type { WorkspacePage } from '@/features/garden-workspace/hooks/workspacePageContext';
import type { EditorHeaderContext } from '@/features/garden-workspace/types/workspaceHeader';
import type { Translator } from '@/shared/i18n/i18n';

/** Where the drafts page stands: choosing a draft, or working in one. */
export type DraftsScreen = { readonly choosingDraft: boolean };

type Language = { readonly t: Translator; readonly locale: string };

/** The line under the header's title: the draft, the correction, the drafts page or the inspected day. */
export function headerSubtitle(
  page: WorkspacePage,
  context: EditorHeaderContext,
  { choosingDraft }: DraftsScreen,
  { t, locale }: Language,
): string | undefined {
  const { draft, correction, metadata, inspection } = page;
  const activeDraft = page.page === 'drafts' && !correction && !choosingDraft && !context.back ? draft : undefined;
  if (activeDraft)
    return t('workspace.draftHeader', {
      name: activeDraft.title,
      date: formatDraftDate(activeDraft.createdAt, locale),
    });
  if (correction) return t('workspace.correcting', { date: correction.event.date });
  if (page.page === 'drafts') {
    if (choosingDraft) return page.phoneBedEdit?.name;
    return draft && context.title ? `${metadata.name} · ${draft.title}` : metadata.name;
  }
  if (inspection.kind === 'planned')
    return `${t('timeline.planned', { date: inspection.date })} · ${inspection.task.title}`;
  return t(inspection.date === dayKey() ? 'workspace.current' : 'workspace.past', { date: inspection.date });
}

/** The notes a screen keeps: the seedbed's, or the open bed's when the screen names one. */
export function headerNoteScope(page: WorkspacePage, context: EditorHeaderContext): NoteTarget | undefined {
  if (page.gardenView === 'seedbed') return { kind: 'seedbed' };
  return context.bedId ? context.noteTarget : undefined;
}

/** On a phone's drafts page, the back button says where it returns: the draft, the bed's recap or the recap. */
export function phoneBackLabel(page: WorkspacePage, t: Translator): string | undefined {
  if (!page.phone || page.page !== 'drafts') return undefined;
  if (page.acting) return t('workspace.backDraft');
  return t(page.phoneBedEdit ? 'phone.backToBedRecap' : 'phone.backToRecap');
}

/** Where the header's back button goes: the screen's own way back, else out of the draft or to the gardens. */
export function headerBack(page: WorkspacePage, back: (() => void) | undefined): () => void {
  if (back)
    return () => {
      if (page.page === 'inspect') back();
      else page.request(back);
    };
  return page.phone && page.page === 'drafts' ? page.backFromPhoneDraft : page.chooseGardens;
}
