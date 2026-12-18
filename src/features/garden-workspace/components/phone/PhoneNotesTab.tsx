import type { PhoneNotesScope } from '@/features/garden-workspace/types/phoneWorkspace';
import { GardenNotes } from '@/features/notes/components/GardenNotes';
import { KeptScreen } from '@/shared/ui/KeptScreen';

type Props = {
  shown: boolean;
  notes: PhoneNotesScope;
  active: boolean;
  revision: number;
  /** Tells whether a note form fills the screen. */
  onScreenChange: (open: boolean) => void;
  onClose: () => void;
};

export function PhoneNotesTab({ shown, notes, active, revision, onScreenChange, onClose }: Props) {
  return (
    <KeptScreen shown={shown} prefix="hidden-phone-feed-" className="flex min-h-0 flex-1 flex-col">
      <GardenNotes
        garden={notes.garden}
        display={{ phone: true, embedded: true, active: active && shown }}
        revision={revision}
        onClose={onClose}
        events={{ onScreenChange, onChooseGardens: notes.onChooseGardens }}
      />
    </KeptScreen>
  );
}
