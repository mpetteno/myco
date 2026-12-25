import { useRef } from 'react';

import { noteTargetKindLabels, noteTargetKey } from '@/domain/notes/notes';
import { useGardenNotes } from '@/features/notes/hooks/useGardenNotes';
import type { NotesGarden, NotesOpening } from '@/features/notes/types/gardenNotes';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ScreenNavigationScope } from '@/shared/navigation/ScreenNavigationScope';

import { NoteDeleteConfirm } from './NoteDeleteConfirm';
import { NoteFilterFields } from './NoteFilterFields';
import { NoteForm } from './NoteForm';
import { NotesFeed } from './NotesFeed';
import { NotesHeader } from './NotesHeader';
import { PhoneNotesPage } from './PhoneNotesPage';

type Props = {
  garden: NotesGarden;
  opening?: NotesOpening;
  /** Sits inside the phone's notes tab, under the workspace header. */
  embedded?: boolean;
  /** The screen can be seen, so it takes the focus and the Back button; it can unless this is false. */
  active?: boolean;
  onClose: () => void;
  /** Tells whether a note form fills the screen. */
  onScreenChange?: (open: boolean) => void;
  /** A note opened directly on the phone was saved. */
  onSaved?: () => void;
  onChooseGardens?: () => void;
};

const noOpening: NotesOpening = {};

/** The notes of a garden: the list with its filters, and the screens to add, edit or delete a note. */
export function GardenNotes({
  garden,
  opening = noOpening,
  embedded,
  active,
  onClose,
  onScreenChange,
  onSaved,
  onChooseGardens,
}: Props) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const notesScreen = useGardenNotes({
    garden,
    opening,
    display: { embedded, active },
    onClose,
    events: { onScreenChange, onSaved },
    heading,
    scroll,
  });
  const { screen, filters, pending } = notesScreen;
  const { location, kind, category } = filters.applied;
  const { target } = opening;
  const phoneLayout = usePhoneLayout();
  const subtitle = target
    ? `${garden.name} · ${'label' in target ? target.label : t(noteTargetKindLabels[target.kind])}`
    : garden.name;

  const header = (
    <NotesHeader
      notesScreen={notesScreen}
      heading={heading}
      subtitle={subtitle}
      backLabel={opening.backLabel}
      onClose={onClose}
      onChooseGardens={onChooseGardens}
    />
  );
  const composer = screen && screen.kind !== 'delete' && (
    <NoteForm
      garden={garden}
      note={notesScreen.note}
      initialTarget={notesScreen.initialTarget}
      pending={pending}
      dirty={notesScreen.dirty}
      events={notesScreen.formEvents}
    />
  );
  const deletion = screen?.kind === 'delete' && (
    <NoteDeleteConfirm onDelete={notesScreen.remove} onCancel={notesScreen.goBack} />
  );
  const filterFields = (
    <NoteFilterFields
      filters={filters}
      targets={garden.targets}
      fixedTarget={!!target}
      onRefresh={notesScreen.reload}
    />
  );
  const feed = (
    <NotesFeed
      key={`${location ? noteTargetKey(location) : ''}:${kind}:${category}`}
      garden={garden}
      filters={notesScreen.feedFilters}
      onAction={notesScreen.openScreen}
      asked={notesScreen.listRead}
    />
  );

  if (phoneLayout) {
    const page = (
      <PhoneNotesPage
        notesScreen={notesScreen}
        scroll={scroll}
        header={header}
        screen={composer || deletion}
        filters={filterFields}
        feed={feed}
        embedded={embedded}
        subtitle={subtitle}
      />
    );
    // The menu leaves the notes as it leaves a sheet that fills the phone: they close first. A tab
    // of the workspace's page is left with that page.
    const leaving = { canLeave: !pending, leave: onClose };
    return embedded ? page : <ScreenNavigationScope value={leaving}>{page}</ScreenNavigationScope>;
  }

  return (
    <section aria-label={t('notes.title')} className="flex min-h-0 flex-1 flex-col pt-[env(safe-area-inset-top)]">
      {header}
      <div
        ref={scroll}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-8"
      >
        <div className="mx-auto w-full max-w-5xl">
          {composer}
          {deletion}
          {/* Kept mounted behind a form, so the feed keeps the pages it has loaded. */}
          {notesScreen.listShown && (
            <div className="space-y-5" hidden={notesScreen.screenOpen} inert={notesScreen.screenOpen}>
              {filterFields}
              {feed}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
