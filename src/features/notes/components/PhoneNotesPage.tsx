import type { ReactNode } from 'react';

import type { NotesScreenState } from '@/features/notes/hooks/useGardenNotes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { FilterSheet } from '@/shared/ui/FilterSheet';
import { Sheet } from '@/shared/ui/Sheet';

/** The parts of the notes screen, drawn by GardenNotes and placed by the phone page. */
export type NotesParts = {
  readonly header: ReactNode;
  readonly composer: ReactNode;
  readonly deletion: ReactNode;
  readonly filters: ReactNode;
  readonly feed: ReactNode;
};

type Props = {
  notes: NotesScreenState;
  parts: NotesParts;
  /** Sits in the notes tab under the workspace header, so the list has no header of its own. */
  embedded: boolean | undefined;
  /** Opened on a new note, so the list is not kept behind it. */
  subtitle: string;
};

/** The notes screen on the phone: the list with its filter sheet, and a form over it. */
export function PhoneNotesPage({ notes, parts, embedded, subtitle }: Props) {
  // The React Compiler cannot compile this: it reads, while rendering, an object that holds a ref.
  'use no memo';
  const { t } = useI18n();
  const { screen, screenOpen, pending, filters } = notes;

  return (
    <section
      data-notes-page
      className={`flex min-h-0 flex-1 flex-col ${!embedded || screen ? 'pt-[env(safe-area-inset-top)]' : ''} pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]`}
    >
      {(!embedded || screenOpen) && parts.header}
      {parts.composer}
      {parts.deletion && (
        <Sheet title={t('notes.delete')} dismissible={!pending} onClose={notes.goBack}>
          {parts.deletion}
        </Sheet>
      )}
      {notes.listShown && (
        <div
          ref={notes.scroll}
          hidden={screenOpen}
          inert={screenOpen}
          className="phone-page-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <div className="phone-content space-y-4">
            {!embedded && <p className={`text-sm break-words ${subduedText}`}>{subtitle}</p>}
            <Button type="button" onClick={() => notes.openScreen({ kind: 'new' })}>
              {t('notes.add')}
            </Button>
            {notes.saved && (
              <p role="status" className="text-sm">
                {t('phone.noteSaved')}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" width="auto" aria-haspopup="dialog" onClick={filters.openSheet}>
                {filters.count ? t('phone.activeFilters', { count: filters.count }) : t('workspace.filters')}
              </Button>
              <Button type="button" variant="secondary" width="auto" onClick={notes.reload}>
                {t('notes.refresh')}
              </Button>
            </div>
            {parts.feed}
          </div>
        </div>
      )}
      {filters.staged && (
        <FilterSheet onClear={filters.clearSheet} onClose={filters.closeSheet} onApply={notes.applyFilters}>
          {parts.filters}
        </FilterSheet>
      )}
    </section>
  );
}
