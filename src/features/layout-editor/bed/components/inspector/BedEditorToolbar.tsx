import type { ReactNode } from 'react';

import type { BedEditorTool, ToolbarTool } from '@/features/layout-editor/bed/utils/bedPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { bottomBar } from '@/shared/ui/classNames';
import { useFieldPrefix } from '@/shared/ui/FieldScope';

type BedEditorToolbarProps = {
  /** The tool pressed, or none while the inspector is closed. */
  pressedTool: BedEditorTool | null;
  onTool: (tool: ToolbarTool) => void;
  disabled: boolean;
  workflowActions?: ReactNode;
  /** The way to what is chosen on the drawing, while the panel does not show it. */
  area?: { readonly label: string; readonly open: () => void };
};

/** The bed editor's toolbar: what is chosen on the drawing on a phone, the summary and advice. */
export function BedEditorToolbar({ pressedTool, onTool, disabled, workflowActions, area }: BedEditorToolbarProps) {
  const { t } = useI18n();
  const prefix = useFieldPrefix();
  const toolButton = (tool: ToolbarTool, label: string) => (
    <div className="min-w-0 flex-1">
      <Button
        id={`${prefix}bed-tool-${tool}`}
        variant="secondary"
        disabled={disabled}
        open={pressedTool === tool}
        aria-controls={`${prefix}bed-inspector`}
        onClick={() => onTool(tool)}
      >
        {label}
      </Button>
    </div>
  );
  return (
    <footer className={bottomBar}>
      {workflowActions && <div className="mx-auto mb-2 grid max-w-7xl grid-cols-2 gap-2">{workflowActions}</div>}
      {/* A row too narrow for all three, as a phone's with the areas chosen together, gives the area's button a line of its own. */}
      <nav
        aria-label={t('editor.bedTools')}
        className="mx-auto flex max-w-7xl flex-wrap gap-1 lg:gap-2 [&_button]:h-full [&_button]:px-2 [&_button]:text-[11px] [&_button]:leading-tight sm:[&_button]:text-xs lg:[&_button]:px-3 lg:[&_button]:text-sm"
      >
        {area && (
          <Button width="auto" className="whitespace-nowrap max-sm:grow" disabled={disabled} onClick={area.open}>
            {area.label}
          </Button>
        )}
        {/* Beside the area's button the two take all the room there is; on a line of its own that button does. */}
        <div className="flex min-w-48 flex-[999_1_0%] gap-1 lg:gap-2">
          {toolButton('summary', t('editor.summary'))}
          {toolButton('suggestions', t('editor.advice'))}
        </div>
      </nav>
    </footer>
  );
}
