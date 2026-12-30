import { wholeGarden } from '@/domain/notes/notes';
import { useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import { CanvasControl } from '@/features/canvas/components/CanvasControl';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The sidebar buttons that start a note, and work without a draft, on what is selected or on the whole garden. */
export function AddControls() {
  const { t } = useI18n();
  const shown = useActualStateShown();
  const { openSidebarNote, addActivity, noteTarget, bed, selectedBed } = shown;
  const { shownState, screen } = shown.props;
  return (
    <>
      {openSidebarNote && (
        <CanvasControl
          icon="add-note"
          label={t('notes.add')}
          disabled={screen.busy}
          onClick={() => openSidebarNote(noteTarget ?? wholeGarden, 'new')}
        />
      )}
      {addActivity && (
        <CanvasControl
          icon="add-activity"
          label={t('planning.addActivity')}
          disabled={screen.busy}
          onClick={() => addActivity(shownState.date, (bed ?? selectedBed)?.id)}
        />
      )}
    </>
  );
}
