import type { ReactNode } from 'react';

import type { GardenDimensions } from '@/domain/layout/garden';
import { gardenAdviceButton, gardenAdvicePanel } from '@/features/advice/components/GardenAdvice';
import { DraftHistoryButton } from '@/features/drafts/components/DraftHistoryButton';
import type { GardenPanel } from '@/features/layout-editor/garden/types/gardenPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { bottomBar } from '@/shared/ui/classNames';
import { useScopedId } from '@/shared/ui/FieldScope';

import { GardenSettingsAction } from './GardenSettingsAction';
import { GardenSummaryButton } from './GardenSummaryButton';

type GardenToolbarProps = {
  workflow: { primary?: ReactNode; secondary?: ReactNode };
  dimensions: GardenDimensions | null;
  hasSelection: boolean;
  onOpen: (panel: GardenPanel) => void;
  open: {
    history?: boolean;
    summary?: boolean;
    advice?: boolean;
    settings?: boolean;
  };
  tools: {
    advice?: boolean;
    showMore?: boolean;
    onHistory?: () => void;
    onGardenSettings?: () => void;
    onEditSelection?: () => void;
  };
  disabled?: boolean;
};

export function GardenToolbar({
  workflow,
  dimensions,
  hasSelection,
  onOpen,
  open,
  tools,
  disabled = false,
}: GardenToolbarProps) {
  const { history: historyOpen = false, summary: summaryOpen = false } = open;
  const { advice: adviceOpen = false, settings: settingsOpen = false } = open;
  const { advice = false, showMore = true, onHistory, onGardenSettings, onEditSelection } = tools;
  const { primary: workflowAction, secondary: secondaryAction } = workflow;
  const { t } = useI18n();
  const adviceButtonId = useScopedId(gardenAdviceButton);
  const advicePanelId = useScopedId(gardenAdvicePanel);
  const hasGarden = !!dimensions;
  return (
    <footer inert={disabled} className={bottomBar}>
      <div className="mx-auto max-w-7xl space-y-2">
        {workflowAction && (
          <div className="grid grid-cols-2 gap-1 sm:gap-2">
            {workflowAction}
            {secondaryAction}
          </div>
        )}
        <nav
          aria-label={t('editor.gardenTools')}
          className="grid auto-cols-fr grid-flow-col gap-1 sm:flex sm:gap-2 [&_button]:h-full [&_button]:px-1 [&_button]:py-1 [&_button]:text-xs [&_button]:leading-tight [&_button]:wrap-anywhere max-[379px]:[&_button]:text-[11px] sm:[&_button]:px-3 sm:[&_button]:text-sm"
        >
          {onEditSelection && (
            <div className="min-w-0 flex-1">
              <Button variant="secondary" onClick={onEditSelection}>
                {t('editor.editBed')}
              </Button>
            </div>
          )}
          <div className="min-w-0 flex-1">
            <GardenSummaryButton
              bedSelected={hasSelection}
              disabled={!hasGarden}
              open={summaryOpen}
              onToggle={() => onOpen(hasSelection ? 'bed-recap' : 'recap')}
            />
          </div>
          {advice && (
            <div className="min-w-0 flex-1">
              <Button
                id={adviceButtonId}
                variant="secondary"
                aria-expanded={adviceOpen}
                aria-pressed={adviceOpen}
                aria-controls={adviceOpen ? advicePanelId : undefined}
                onClick={() => onOpen('advice')}
              >
                {t('editor.advice')}
              </Button>
            </div>
          )}
          {onHistory && (
            <div className="min-w-0 flex-1">
              <DraftHistoryButton open={historyOpen} onToggle={onHistory} />
            </div>
          )}
          {onGardenSettings && (
            <div className="min-w-0 flex-1">
              <GardenSettingsAction onClick={onGardenSettings} open={settingsOpen} />
            </div>
          )}
          {showMore && (
            <div className="min-w-0 flex-1">
              <Button
                variant="secondary"
                aria-haspopup="dialog"
                aria-label={hasSelection ? t('editor.moreBedActions') : t('editor.moreGardenActions')}
                onClick={() => onOpen('actions')}
              >
                {t('editor.more')}
              </Button>
            </div>
          )}
        </nav>
      </div>
    </footer>
  );
}
