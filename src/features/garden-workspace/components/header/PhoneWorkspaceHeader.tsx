import type { RefObject } from 'react';

import type {
  HeaderHeading,
  HeaderMenu,
  HeaderNavigation,
  HeaderParts,
} from '@/features/garden-workspace/types/workspaceHeader';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  heading: HeaderHeading;
  headingRef: RefObject<HTMLHeadingElement | null>;
  mode: { readonly correction: boolean; readonly bed: boolean; readonly stateBesideTitle: boolean };
  navigation: Pick<HeaderNavigation, 'onBack' | 'onName'>;
  menu: HeaderMenu;
  busy: boolean;
  parts: HeaderParts;
  /** The tools sheet, when the header has tools to put in it. */
  tools: { readonly shown: boolean; readonly open: boolean; readonly setOpen: (open: boolean) => void };
};

export function PhoneWorkspaceHeader({ heading, headingRef, mode, navigation, menu, busy, parts, tools }: Props) {
  const { t } = useI18n();
  const { title, subtitle, status, backLabel } = heading;
  const { stateSelector, viewSelector, planAction, draftButtons, notesAction, actions } = parts;
  const { onName } = navigation;
  return (
    <>
      <PageHeader
        tone={mode.correction ? 'draft' : 'default'}
        back={<BackButton label={backLabel ?? t('editor.backGarden')} onClick={navigation.onBack} disabled={busy} />}
        actions={
          <>
            <ThemeToggle />
            <WorkspaceNav
              phoneMenu
              onChooseGardens={menu.onChooseGardens}
              onOpenCalendar={menu.onOpenCalendar}
              calendarDisabled={busy}
            />
          </>
        }
      >
        <PageTitle ref={headingRef} title={title} control={mode.stateBesideTitle ? stateSelector : undefined} />
      </PageHeader>
      <div className="phone-editor-controls">
        {planAction ?? notesAction}
        {draftButtons}
        {tools.shown && (
          <Button
            variant="secondary"
            width="auto"
            disabled={busy}
            aria-haspopup="dialog"
            onClick={() => tools.setOpen(true)}
          >
            {t('phone.tools')}
          </Button>
        )}
        {status && <div className="min-w-0 text-sm">{status}</div>}
      </div>
      {tools.shown && tools.open && (
        <Sheet title={t('phone.tools')} onClose={() => tools.setOpen(false)}>
          <div className="grid justify-items-start gap-3">
            {subtitle && <p className={`text-sm break-words ${subduedText}`}>{subtitle}</p>}
            {onName && (
              <Button
                variant="secondary"
                width="auto"
                disabled={busy}
                onClick={() => {
                  tools.setOpen(false);
                  onName();
                }}
              >
                {t('editor.chooseGardenTitle')}
              </Button>
            )}
            {!mode.bed && viewSelector}
            {!mode.correction && !mode.stateBesideTitle && stateSelector}
            {planAction && notesAction}
            {actions}
          </div>
        </Sheet>
      )}
    </>
  );
}
