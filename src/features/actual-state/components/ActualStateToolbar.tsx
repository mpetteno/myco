import { wholeGarden } from '@/domain/notes/noteModel';
import { useActualStateCommands, useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import { GardenSummaryButton } from '@/features/layout-editor/garden/components/GardenSummaryButton';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { bottomBar } from '@/shared/ui/classNames';
import { useScopedId } from '@/shared/ui/FieldScope';

import { ActualStateWideTools } from './ActualStateWideTools';

/** The bar under Actual state: notes, inspect bed, summary, and on wide screens calendar, settings and more. */
export function ActualStateToolbar() {
  const { t } = useI18n();
  const summaryId = useScopedId('bed-tool-recap');
  const inspectorId = useScopedId('bed-inspector');
  const shown = useActualStateShown();
  const actions = useActualStateCommands();
  const { settingsPending } = shown;
  const { screen, navigation, calendar, records, onNotes } = shown.props;
  const { bedFocus } = navigation;
  const { bed, selectedBed } = shown;
  return (
    <footer inert={settingsPending} className={bottomBar}>
      <nav
        aria-label={t('editor.gardenTools')}
        className="mx-auto flex max-w-7xl gap-1 sm:gap-2 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:px-1 [&>button]:text-xs sm:[&>button]:px-3 sm:[&>button]:text-sm"
      >
        {screen.phoneLayout && onNotes && (
          <Button variant="secondary" disabled={screen.busy} onClick={() => onNotes(shown.noteTarget ?? wholeGarden)}>
            {t('notes.title')}
          </Button>
        )}
        {!bedFocus && selectedBed && (
          <Button onClick={() => actions.inspectBed(selectedBed.id)}>{t('workspace.inspectBed')}</Button>
        )}
        {!shown.showingSeedbed &&
          (bedFocus ? (
            <Button
              variant="secondary"
              id={summaryId}
              disabled={!bed || calendar.reviewing}
              aria-controls={bed ? inspectorId : undefined}
              aria-pressed={shown.summaryActive}
              aria-expanded={shown.summaryActive}
              onClick={actions.showSummary}
            >
              {t('editor.summary')}
            </Button>
          ) : (
            <GardenSummaryButton
              bedSelected={!!selectedBed}
              open={shown.gardenSummaryOpen}
              disabled={(!shown.scene && !records.renderPlantStatistics) || calendar.reviewing}
              onToggle={actions.showSummary}
            />
          ))}
        {!screen.phoneLayout && <ActualStateWideTools />}
      </nav>
    </footer>
  );
}
