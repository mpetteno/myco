import { wholeGarden } from '@/domain/notes/noteModel';
import { useInspectionCommands, useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import { GardenSummaryButton } from '@/features/layout-editor/garden/components/GardenSummaryButton';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { bottomBar } from '@/shared/ui/classNames';
import { useScopedId } from '@/shared/ui/FieldScope';

import { InspectionWideTools } from './InspectionWideTools';

/** The bar under Actual state: notes, inspect bed, summary, and on wide screens calendar, settings and more. */
export function InspectionToolbar() {
  const { t } = useI18n();
  const summaryId = useScopedId('bed-tool-recap');
  const inspectorId = useScopedId('bed-inspector');
  const scene = useInspectionShown();
  const actions = useInspectionCommands();
  const { settingsPending } = scene;
  const { screen, navigation, calendar, records, onNotes } = scene.props;
  const { bedFocus } = navigation;
  const { bed, selectedBed } = scene;
  return (
    <footer inert={settingsPending} className={bottomBar}>
      <nav
        aria-label={t('editor.gardenTools')}
        className="mx-auto flex max-w-7xl gap-1 sm:gap-2 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:px-1 [&>button]:text-xs sm:[&>button]:px-3 sm:[&>button]:text-sm"
      >
        {screen.phone && onNotes && (
          <Button variant="secondary" disabled={screen.busy} onClick={() => onNotes(scene.noteTarget ?? wholeGarden)}>
            {t('notes.title')}
          </Button>
        )}
        {!bedFocus && selectedBed && (
          <Button onClick={() => actions.inspectBed(selectedBed.id)}>{t('workspace.inspectBed')}</Button>
        )}
        {!scene.showingSeedbed &&
          (bedFocus ? (
            <Button
              variant="secondary"
              id={summaryId}
              disabled={!bed || calendar.reviewing}
              aria-controls={bed ? inspectorId : undefined}
              aria-pressed={scene.summaryActive}
              aria-expanded={scene.summaryActive}
              onClick={actions.showSummary}
            >
              {t('editor.summary')}
            </Button>
          ) : (
            <GardenSummaryButton
              bedSelected={!!selectedBed}
              open={scene.gardenSummaryOpen}
              disabled={(!scene.document && !records.plantStatistics) || calendar.reviewing}
              onToggle={actions.showSummary}
            />
          ))}
        {!screen.phone && <InspectionWideTools />}
      </nav>
    </footer>
  );
}
