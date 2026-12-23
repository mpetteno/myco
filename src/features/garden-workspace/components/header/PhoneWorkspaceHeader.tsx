import type { RefObject } from 'react';

import type { HeaderParts, WorkspaceHeaderView } from '@/features/garden-workspace/types/workspaceHeader';
import { useSidewaysPhone } from '@/shared/hooks/useSidewaysPhone';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import { HeaderMenu } from '@/shared/navigation/HeaderMenu';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  view: WorkspaceHeaderView;
  parts: HeaderParts;
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Whether the Tools sheet is open. */
  toolsOpen: boolean;
  onToolsOpen: (open: boolean) => void;
};

/**
 * The workspace header on a phone: the title with its way back and the menu, then a row of controls
 * with Undo and Redo, and the Tools sheet. A phone held sideways has the controls in the title's row,
 * where they scroll when they do not fit, all but Undo and Redo.
 */
export function PhoneWorkspaceHeader({ view, parts, headingRef, toolsOpen, onToolsOpen }: Props) {
  const { t } = useI18n();
  const { title, subtitle, status, back, busy } = view;
  const { stateSelector, viewSelector, planAction, draftButtons, notesAction, actions } = parts;
  const { onName } = view.controls;
  const arrow = { onClick: back.go, disabled: busy };
  useBackStep(backLevels.screen, arrow);
  useBackStep(backLevels.nested, back.nested ? arrow : undefined);
  const sideways = useSidewaysPhone();
  const controls = (
    <>
      {view.isCorrection && subtitle && <p className="min-w-0 text-sm">{subtitle}</p>}
      {planAction ?? notesAction}
      {draftButtons}
      {view.toolsSheet && (
        <Button
          variant="secondary"
          width="auto"
          disabled={busy}
          aria-haspopup="dialog"
          onClick={() => onToolsOpen(true)}
        >
          {t('phone.tools')}
        </Button>
      )}
    </>
  );
  const statusText = status && <div className="min-w-0 text-sm">{status}</div>;
  const header = (
    <PageHeader
      tone={view.isCorrection ? 'draft' : 'default'}
      back={<BackButton label={back.label} onClick={back.go} disabled={busy} />}
      // The plain header has never turned the menu's Calendar off while the workspace is busy.
      actions={<HeaderMenu phoneMenu onChooseGardens={view.onChooseGardens} calendarDisabled={!view.isPlain && busy} />}
    >
      {view.isPlain ? (
        <PageTitle title={title} subtitle={subtitle} />
      ) : (
        <>
          <div className={`flex flex-1 ${sideways ? 'min-w-40' : 'min-w-0'}`}>
            <PageTitle ref={headingRef} title={title} control={view.stateBesideTitle ? stateSelector : undefined} />
          </div>
          {sideways && (
            <>
              <div className="phone-title-controls">
                {statusText}
                {controls}
              </div>
              {actions}
            </>
          )}
        </>
      )}
    </PageHeader>
  );
  if (view.isPlain) return header;
  return (
    <>
      {header}
      {!sideways && (
        <div className="phone-editor-controls">
          {controls}
          {actions}
          {statusText}
        </div>
      )}
      {view.toolsSheet && toolsOpen && (
        <Sheet title={t('phone.tools')} onClose={() => onToolsOpen(false)}>
          <div className="grid justify-items-start gap-3">
            {subtitle && <p className={`text-sm break-words ${subduedText}`}>{subtitle}</p>}
            {onName && (
              <Button
                variant="secondary"
                width="auto"
                disabled={busy}
                onClick={() => {
                  onToolsOpen(false);
                  onName();
                }}
              >
                {t('editor.chooseGardenTitle')}
              </Button>
            )}
            {!view.isBed && viewSelector}
            {!view.isCorrection && !view.stateBesideTitle && stateSelector}
            {planAction && notesAction}
          </div>
        </Sheet>
      )}
    </>
  );
}
