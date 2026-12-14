import type { PhoneNoteView, PhoneNotesScope } from '@/features/garden-workspace/types/phoneWorkspace';
import { GardenNotes } from '@/features/notes/components/GardenNotes';

type Props = {
  view: PhoneNoteView;
  notes: PhoneNotesScope;
  active: boolean;
  revision: number;
  backLabel: string | undefined;
  onClose: () => void;
  /** A note changed, so the notes tab reads again. */
  onChange: () => void;
  onSaved: () => void;
};

export function PhoneNoteOverlay({ view, notes, active, revision, backLabel, onClose, onChange, onSaved }: Props) {
  return (
    <GardenNotes
      {...notes}
      active={active}
      startInForm={view.mode === 'create'}
      defaultTarget={view.target}
      target={view.mode === 'view' ? view.target : undefined}
      revision={revision}
      onClose={onClose}
      backLabel={backLabel}
      onChange={onChange}
      onSaved={onSaved}
    />
  );
}
