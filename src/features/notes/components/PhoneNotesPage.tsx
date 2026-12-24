import type { ReactNode, RefObject } from 'react';

import type { NotesScreenState } from '@/features/notes/hooks/useGardenNotes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { FilterSheet } from '@/shared/ui/FilterSheet';
import { StatusText } from '@/shared/ui/StatusText';

// What the phone page reads of the notes screen.
type PageNotes = Pick<
  NotesScreenState,
  'screenOpen' | 'listShown' | 'saved' | 'filters' | 'openScreen' | 'reload' | 'applyFilters'
>;

type Props = {
  notesScreen: PageNotes;
  /** The list's scroller, which the notes screen puts back at its top. */
  scroll: RefObject<HTMLDivElement | null>;
  /** The parts of the notes screen, drawn by GardenNotes and placed here: the header, the form
   * or the delete question open over the list, the filter fields and the list. */
  header: ReactNode;
  screen: ReactNode;
  filters: ReactNode;
  feed: ReactNode;
  /** Sits in the notes tab under the workspace header, so the list has no header of its own. */
  embedded: boolean | undefined;
  /** Opened on a new note, so the list is not kept behind it. */
  subtitle: string;
};

/** The notes screen on the phone: the list with its filter sheet, and a form over it. */
export function PhoneNotesPage({
  notesScreen,
  scroll,
  header,
  screen,
  filters: filterFields,
  feed,
  embedded,
  subtitle,
}: Props) {
  const { t } = useI18n();
  const { screenOpen, filters } = notesScreen;

  return (
    <section
      aria-label={t('notes.title')}
      className={`flex min-h-0 flex-1 flex-col ${!embedded || screenOpen ? 'pt-[env(safe-area-inset-top)]' : ''} pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]`}
    >
      {(!embedded || screenOpen) && header}
      {screen}
      {notesScreen.listShown && (
        <div
          ref={scroll}
          hidden={screenOpen}
          inert={screenOpen}
          className="phone-page-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <div className="phone-content space-y-4">
            {!embedded && <p className={`text-sm break-words ${subduedText}`}>{subtitle}</p>}
            <Button type="button" onClick={() => notesScreen.openScreen({ kind: 'new' })}>
              {t('notes.add')}
            </Button>
            <StatusText>{notesScreen.saved && t('phone.noteSaved')}</StatusText>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" width="auto" aria-haspopup="dialog" onClick={filters.openSheet}>
                {filters.count ? t('filters.active', { count: filters.count }) : t('filters.title')}
              </Button>
              <Button type="button" variant="secondary" width="auto" onClick={notesScreen.reload}>
                {t('notes.refresh')}
              </Button>
            </div>
            {feed}
          </div>
        </div>
      )}
      {filters.staged && (
        <FilterSheet onClear={filters.clearSheet} onClose={filters.closeSheet} onApply={notesScreen.applyFilters}>
          {filterFields}
        </FilterSheet>
      )}
    </section>
  );
}
