import { gardenAdviceButton, gardenAdvicePanel } from '@/features/advice/utils/adviceViews';
import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { useScopedId } from '@/shared/ui/FieldScope';

import { DraftHistoryButton } from './DraftHistoryButton';
import { GardenSettingsAction } from './GardenSettingsAction';
import { GardenSummaryButton } from './GardenSummaryButton';

type Props = { editor: GardenEditorModel };

/** The garden's tools in the editor's bar: the bed in hand, the summary, the advice, the history, the settings and More. */
export function GardenEditorTools({ editor }: Props) {
  const { t } = useI18n();
  const { view, viewActions, flags, shownSelection, draft, onGardenSettings } = editor;
  const adviceButtonId = useScopedId(gardenAdviceButton);
  const advicePanelId = useScopedId(gardenAdvicePanel);
  const hasSelection = !!shownSelection;
  return (
    <>
      {editor.phoneLayout && shownSelection && (
        <div className="min-w-min flex-1">
          <Button variant="secondary" onClick={() => viewActions.editBed(shownSelection.id)}>
            {t('editor.editBed')}
          </Button>
        </div>
      )}
      <div className="min-w-min flex-1">
        <GardenSummaryButton
          bedSelected={hasSelection}
          open={flags.summaryOpen}
          onToggle={() => viewActions.togglePanel(hasSelection ? 'bed-summary' : 'summary')}
        />
      </div>
      {!!draft?.advice && (
        <div className="min-w-min flex-1">
          <Button
            id={adviceButtonId}
            variant="secondary"
            open={flags.adviceOpen}
            aria-controls={flags.adviceOpen ? advicePanelId : undefined}
            onClick={() => viewActions.togglePanel('advice')}
          >
            {t('editor.advice')}
          </Button>
        </div>
      )}
      {!!draft?.draftHistory && (
        <div className="min-w-min flex-1">
          <DraftHistoryButton open={view.historyOpen} onToggle={viewActions.toggleHistory} />
        </div>
      )}
      {onGardenSettings && (
        // On a phone it is an icon alone: the words beside it need the room.
        <div className="w-11 flex-none sm:w-auto sm:min-w-min sm:flex-1">
          <GardenSettingsAction onClick={onGardenSettings} open={flags.settingsOpen} />
        </div>
      )}
      {flags.showMore && (
        <div className="min-w-min flex-1">
          <Button
            variant="secondary"
            aria-haspopup="dialog"
            aria-label={hasSelection ? t('editor.moreBedActions') : t('editor.moreGardenActions')}
            onClick={() => viewActions.togglePanel('more')}
          >
            {t('editor.more')}
          </Button>
        </div>
      )}
    </>
  );
}
