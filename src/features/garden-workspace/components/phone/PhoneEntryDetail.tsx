import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { NoteTarget } from '@/domain/notes/notes';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import type { PhoneWork } from '@/features/garden-workspace/types/phoneWorkspace';
import { activityTarget } from '@/features/garden-workspace/utils/phoneDetail';
import type { PhoneNoteMode } from '@/features/notes/components/PhoneNoteActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PhoneActivityDetail } from './PhoneActivityDetail';

type Props = {
  entry: CalendarEntry;
  targets: readonly NoteTarget[];
  work: PhoneWork;
  recordPending: boolean;
  onRecord: (shownState: ShownState) => void;
  /** Asks before the activity, once done, is undone. */
  onUndo: (shownState: ShownState) => void;
  /** Asks before the activity, still planned or cancelled, is deleted. */
  onDelete: (shownState: ShownState) => void;
  onNotes: (target: NoteTarget, mode: PhoneNoteMode, origin: HTMLElement) => void;
};

export function PhoneEntryDetail(props: Props) {
  const { entry, targets, work, recordPending, onRecord, onUndo, onDelete, onNotes } = props;
  const { t } = useI18n();
  const target = activityTarget(entry, targets);
  return (
    <>
      <PhoneActivityDetail
        key={entry.id}
        entry={entry}
        load={work.loadActivity}
        recordPending={recordPending}
        seedbedEvents={work.seedbedEvents}
        onRecord={onRecord}
        onUndo={onUndo}
        onDelete={onDelete}
      />
      {target && (
        <Button variant="secondary" onClick={(event) => onNotes(target, 'create', event.currentTarget)}>
          {t('notes.add')}
        </Button>
      )}
    </>
  );
}
