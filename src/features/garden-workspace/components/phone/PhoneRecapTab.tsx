import type { ReactNode, RefObject } from 'react';

import { wholeGarden } from '@/domain/notes/notes';
import type { NoteTarget } from '@/domain/notes/notes';
import type { PhoneStatus } from '@/features/garden-workspace/types/phoneWorkspace';
import { phoneScrollClass } from '@/features/garden-workspace/utils/phoneTabs';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import type { PhoneNoteMode } from '@/features/notes/components/PhoneNoteActions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { StatusText } from '@/shared/ui/StatusText';

import { PhoneRetry } from './PhoneRetry';

type Props = {
  shown: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  status: PhoneStatus;
  /** The saved-note notice and the work retry, each when there is one. */
  notices: ReactNode;
  onNotes: (target: NoteTarget, mode: PhoneNoteMode, origin: HTMLElement) => void;
  onRefresh: () => void;
  /** The garden as recorded, its places and the recap's buttons. */
  children: ReactNode;
};

/** The recap a phone opens on: the garden's notes and what is being read, over what the workspace places inside. */
export function PhoneRecapTab({ shown, scrollRef, status, notices, onNotes, onRefresh, children }: Props) {
  const { t } = useI18n();
  return (
    <div ref={scrollRef} hidden={!shown} inert={!shown} className={phoneScrollClass}>
      <div className="phone-content space-y-6">
        <PhoneNoteActions target={wholeGarden} onOpen={onNotes} />
        {notices}
        {status.recapLoading && <StatusText>{t('workspace.readingVersion')}</StatusText>}
        {status.recapError && (
          <PhoneRetry message="phone.loadRecapFailed" disabled={status.refreshing} onRetry={onRefresh} />
        )}
        {children}
      </div>
    </div>
  );
}
