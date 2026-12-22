import type { ReactNode } from 'react';

import type { BedEditorTool } from '@/features/layout-editor/bed/utils/bedPanel';
import { DraftHistoryButton } from '@/features/layout-editor/garden/components/DraftHistoryButton';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { bottomBar } from '@/shared/ui/classNames';
import { useFieldPrefix } from '@/shared/ui/FieldScope';

type BedEditorToolbarProps = {
  /** The tool pressed, or none while the inspector is closed or covered. */
  pressedTool: BedEditorTool | null;
  onTool: (tool: 'recap' | 'suggestions') => void;
  disabled: boolean;
  historyOpen?: boolean;
  onHistory?: () => void;
  workflowActions?: ReactNode;
  onEditArea?: () => void;
};

export function BedEditorToolbar({
  pressedTool,
  onTool,
  disabled,
  onHistory,
  historyOpen = false,
  workflowActions,
  onEditArea,
}: BedEditorToolbarProps) {
  const { t } = useI18n();
  const prefix = useFieldPrefix();
  return (
    <footer className={bottomBar}>
      {workflowActions && <div className="mx-auto mb-2 grid max-w-7xl grid-cols-2 gap-2">{workflowActions}</div>}
      <nav
        aria-label={t('editor.bedTools')}
        className="mx-auto flex max-w-7xl gap-1 lg:gap-2 [&_button]:h-full [&_button]:px-2 [&_button]:text-[11px] [&_button]:leading-tight sm:[&_button]:text-xs lg:[&_button]:px-3 lg:[&_button]:text-sm"
      >
        {onEditArea && (
          <Button width="auto" className="whitespace-nowrap" disabled={disabled} onClick={onEditArea}>
            {t('phone.editArea')}
          </Button>
        )}
        {(
          [
            ['recap', t('editor.summary')],
            ['history', ''],
            ['suggestions', t('editor.advice')],
          ] as const
        ).map(([value, label]) =>
          value === 'history' ? (
            onHistory && (
              <div key="history" className="min-w-0 flex-1">
                <DraftHistoryButton open={historyOpen} onToggle={onHistory} disabled={disabled} />
              </div>
            )
          ) : (
            <div key={value} className="min-w-0 flex-1">
              <Button
                id={`${prefix}bed-tool-${value}`}
                aria-label={value === 'suggestions' ? t('editor.suggestions') : label}
                variant="secondary"
                disabled={disabled}
                aria-pressed={pressedTool === value}
                aria-controls={`${prefix}bed-inspector`}
                aria-expanded={pressedTool === value}
                onClick={() => onTool(value)}
              >
                {value === 'recap' ? (
                  <>
                    <span className="sm:hidden">{t('editor.recap')}</span>
                    <span className="hidden sm:inline">{label}</span>
                  </>
                ) : (
                  label
                )}
              </Button>
            </div>
          ),
        )}
      </nav>
    </footer>
  );
}
