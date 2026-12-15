import type { ReactNode } from 'react';

import { BedInspectorPanel } from '@/features/layout-editor/bed/components/inspector/BedInspectorPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  /** Hidden while the calendar or the plant selection takes the space. */
  hidden: boolean;
  open: boolean | undefined;
  showingArea: boolean;
  onClose: () => void;
  /** Opens the selected area's notes; absent when the area has no notes button. */
  onNotes?: () => void;
  notesDisabled?: boolean;
  children: ReactNode;
};

export function RecordedBedPanel({ hidden, open, showingArea, onClose, onNotes, notesDisabled, children }: Props) {
  const { t } = useI18n();
  return (
    <div hidden={hidden} inert={hidden} className={hidden ? 'hidden' : 'contents'}>
      <BedInspectorPanel
        title={t(showingArea ? 'workspace.areaDetails' : 'editor.bedSummary')}
        open={hidden ? false : open}
        phoneFull
        onClose={onClose}
        focusTarget={showingArea ? 'bed-area-canvas' : 'bed-tool-recap'}
      >
        {onNotes && (
          <Button type="button" variant="secondary" disabled={notesDisabled} onClick={onNotes}>
            {t('notes.title')}
          </Button>
        )}
        {children}
      </BedInspectorPanel>
    </div>
  );
}
