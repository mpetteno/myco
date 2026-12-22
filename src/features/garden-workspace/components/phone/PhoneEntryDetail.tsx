import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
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
  onRecord: (inspection: GardenInspection) => void;
  onNotes: (target: NoteTarget, mode: PhoneNoteMode, origin: HTMLElement) => void;
};

export function PhoneEntryDetail({ entry, targets, work, recordPending, onRecord, onNotes }: Props) {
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
      />
      {target && (
        <Button variant="secondary" onClick={(event) => onNotes(target, 'create', event.currentTarget)}>
          {t('notes.add')}
        </Button>
      )}
    </>
  );
}
