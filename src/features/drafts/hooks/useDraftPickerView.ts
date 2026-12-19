/*
 * Filters the draft picker's list by status (active or closed) and author, and keeps the draft
 * chosen. Each status remembers its own author filter, listed even when that author has no draft
 * left in it; the newest draft is chosen by default when the list shows the reader's own drafts or
 * the closed ones.
 */

import { useState } from 'react';

import type { GardenDraftSummary } from '@/domain/activities/gardenTimeline';
import type { DraftPickerView } from '@/features/drafts/types/draftPicker';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function useDraftPickerView(
  drafts: readonly GardenDraftSummary[],
  closableIds: ReadonlySet<string>,
): DraftPickerView {
  // The React Compiler cannot compile this: it refers to a function above its declaration.
  'use no memo';
  const { t } = useI18n();
  const userId = useSignedInUser().id;
  const [activeAuthor, setActiveAuthor] = useState(userId);
  const [closedAuthor, setClosedAuthor] = useState('all');
  const [choice, setChoice] = useState<string>();
  const [showClosed, setShowClosed] = useState(false);
  const hasClosedDrafts = drafts.some((draft) => draft.closedAt);
  const closed = hasClosedDrafts && showClosed;
  const author = closed ? closedAuthor : activeAuthor;
  const setAuthor = closed ? setClosedAuthor : setActiveAuthor;
  const shown = drafts.filter((draft) => Boolean(draft.closedAt) === closed);
  const creators = new Map(shown.map((draft) => [draft.createdBy ?? '', authorLabel(draft)]));
  // An author chosen before their last draft here closed stays an option, so the select shows
  // the filter the list applies, as the calendar does for a bed.
  if (author !== 'all' && author !== userId && !creators.has(author)) creators.set(author, missingAuthorLabel(author));
  const options = shown
    .filter((draft) => author === 'all' || (draft.createdBy ?? '') === author)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id));
  const defaultDraft = author === userId || closed ? options[0] : undefined;
  const chosen = options.find((draft) => draft.id === choice) ?? defaultDraft;
  const canClose = !closed && !!chosen && closableIds.has(chosen.id);

  function authorLabel(draft: GardenDraftSummary) {
    if (draft.createdBy === userId) return t('workspace.you');
    if (!draft.createdBy) return t('workspace.unknownCreator');
    if (draft.creatorLeft) return t('workspace.formerMember');
    return draft.creatorLabel || t('workspace.collaborator', { id: draft.createdBy.slice(-6) });
  }

  function missingAuthorLabel(id: string) {
    const draft = drafts.find((value) => (value.createdBy ?? '') === id);
    if (draft) return authorLabel(draft);
    return id ? t('workspace.collaborator', { id: id.slice(-6) }) : t('workspace.unknownCreator');
  }

  function viewDrafts(next: boolean) {
    setShowClosed(next);
    setChoice(undefined);
  }

  function chooseAuthor(next: string) {
    setAuthor(next);
    setChoice(undefined);
  }

  return {
    closed,
    hasClosedDrafts,
    shown,
    author,
    creators,
    options,
    chosen,
    canClose,
    authorLabel,
    viewDrafts,
    showActive: () => setShowClosed(false),
    chooseAuthor,
    choose: setChoice,
  };
}
