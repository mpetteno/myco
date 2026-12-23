import type { PhoneNoteView, PhoneNotesScope } from '@/features/garden-workspace/types/phoneWorkspace';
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
      opening={{
        startInForm: view.mode === 'create',
        defaultTarget: view.target,
        target: view.mode === 'view' ? view.target : undefined,
        backLabel,
      }}
      display={{ phoneLayout: true, active }}
      onClose={onClose}
      events={{ onSaved, onChooseGardens: notes.onChooseGardens }}
    />
  );
}
