import type { PhoneNoteView, PhoneNotesScope } from '@/features/garden-workspace/types/phoneWorkspace';
import { noteOpening } from '@/features/garden-workspace/utils/phoneDetail';
import { GardenNotes } from '@/features/notes/components/GardenNotes';

type Props = {
  view: PhoneNoteView;
  notes: PhoneNotesScope;
  active: boolean;
  backLabel: string | undefined;
  onClose: () => void;
  onSaved: () => void;
};

export function PhoneNoteOverlay({ view, notes, active, backLabel, onClose, onSaved }: Props) {
  return (
    <GardenNotes
      garden={notes.garden}
      opening={noteOpening(view, backLabel)}
      active={active}
      onClose={onClose}
      onSaved={onSaved}
      onChooseGardens={notes.onChooseGardens}
    />
  );
}
