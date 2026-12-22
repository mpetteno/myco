import { useRef } from 'react';

import { noteTargetKindLabels, targetKey } from '@/domain/notes/noteModel';
import { useGardenNotes } from '@/features/notes/hooks/useGardenNotes';
import type { NotesDisplay, NotesEvents, NotesGarden, NotesOpening } from '@/features/notes/types/gardenNotes';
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
  display?: NotesDisplay;
  onClose: () => void;
  events?: NotesEvents;
};

/** The notes of a garden: the list with its filters, and the screens to add, edit or delete a note. */
export function GardenNotes({ garden, opening = {}, display = {}, onClose, events = {} }: Props) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const notes = useGardenNotes({ garden, opening, display, onClose, events, heading, scroll });
  const { screen, filters, pending } = notes;
  const { location, kind, category } = filters.applied;
  const { target } = opening;
  const { phone } = display;
  const subtitle = target
    ? `${garden.name} · ${'label' in target ? target.label : t(noteTargetKindLabels[target.kind])}`
    : garden.name;

  const header = (
    <NotesHeader
      notes={notes}
      heading={heading}
      subtitle={subtitle}
      backLabel={opening.backLabel}
      phone={phone}
      onClose={onClose}
      onChooseGardens={events.onChooseGardens}
    />
  );
  const composer = screen && screen.kind !== 'delete' && (
    <NoteForm
      garden={garden}
      note={notes.note}
      initialTarget={notes.initialTarget}
      pending={pending}
      dirty={notes.dirty}
      events={{
        onPending: notes.setPending,
        onDirty: notes.markDirty,
        onSaved: notes.noteSaved,
        onCancel: notes.goBack,
        onDiscard: notes.discard,
      }}
      phone={phone}
    />
  );
  const deletion = screen?.kind === 'delete' && <NoteDeleteConfirm onDelete={notes.remove} onCancel={notes.goBack} />;
  const filterFields = (
    <NoteFilterFields
      filters={filters}
      targets={garden.targets}
      fixedTarget={!!target}
      phone={phone}
      onRefresh={notes.reload}
    />
  );
  const feed = (
    <NotesFeed
      key={`${location ? targetKey(location) : ''}:${kind}:${category}`}
      garden={garden}
      filters={{ target: target ?? location, kind, category }}
      onAction={notes.openScreen}
      asked={notes.listRead}
      phone={phone}
    />
  );

  if (phone) {
    const page = (
      <PhoneNotesPage
        notes={notes}
        scroll={scroll}
        parts={{ header, composer, deletion, filters: filterFields, feed }}
        embedded={display.embedded}
        subtitle={subtitle}
      />
    );
    // The menu leaves the notes as it leaves a sheet that fills the phone: they close first. A tab
    // of the workspace's page is left with that page.
    const leaving = { canLeave: !pending, leave: onClose };
    return display.embedded ? page : <ScreenNavigationScope value={leaving}>{page}</ScreenNavigationScope>;
  }

  return (
    <section data-notes-page className="flex min-h-0 flex-1 flex-col pt-[env(safe-area-inset-top)]">
      {header}
      <div
        ref={scroll}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-8"
      >
        <div className="mx-auto w-full max-w-5xl">
          {composer}
          {deletion}
          {/* Kept mounted behind a form, so the feed keeps the pages it has loaded. */}
          {notes.listShown && (
            <div className="space-y-5" hidden={notes.screenOpen} inert={notes.screenOpen}>
              {filterFields}
              {feed}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
