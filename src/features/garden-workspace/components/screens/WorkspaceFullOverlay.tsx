import type { ReactNode } from 'react';

import { TimelinePreview } from '@/features/actual-state/components/TimelinePreview';
import { TimelineSelectionActions } from '@/features/actual-state/components/TimelineSelectionActions';
import { PhoneFullSelection } from '@/features/garden-workspace/components/phone/PhoneFullSelection';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

type Props = { screen: WorkspaceScreen; form: ReactNode };

const selectionPanel =
  'max-h-[55%] min-h-0 shrink-0 overflow-y-auto border-t border-stone-200 p-4 lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l xl:w-96 dark:border-stone-800';

/** What the full calendar shows over itself: a selected activity, or a dialog opened from it. */
export function WorkspaceFullOverlay({ screen, form }: Props) {
  const { t } = useI18n();
  const { fullSelection, inline, metadata, busy } = screen;
  return (
    <EditorScreen
      toolbar={null}
      header={
        <PageHeader
          back={
            <BackButton
              label={t('workspace.backWork')}
              onClick={() => {
                if (inline === 'full') screen.request(() => screen.send({ type: 'dialogClosed' }));
                else screen.setFullSelection(undefined);
              }}
            />
          }
          actions={
            <>
              <ThemeToggle />
              <WorkspaceNav />
            </>
          }
        >
          <PageTitle title={t('timeline.calendar')} subtitle={fullSelection?.garden.name ?? metadata.name} />
        </PageHeader>
      }
    >
      {screen.phone ? (
        <div data-page-scroll className="phone-page-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="phone-content space-y-6">
            {inline === 'full'
              ? form
              : fullSelection && (
                  <PhoneFullSelection {...screen.screenValues.fullSelection} selection={fullSelection} />
                )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {fullSelection && (
            <TimelinePreview
              inspection={fullSelection.value}
              seedbedEvents={fullSelection.garden.id === metadata.id ? screen.seedbedEvents : undefined}
            />
          )}
          <div className={fullSelection ? selectionPanel : 'min-h-0 flex-1 overflow-y-auto p-4'}>
            <div className="mx-auto max-w-xl">
              {inline === 'full'
                ? form
                : fullSelection && (
                    <TimelineSelectionActions
                      inspection={fullSelection.value}
                      busy={busy}
                      manageLayout={fullSelection.garden.id === metadata.id}
                      onAction={(kind, value) => screen.handleSelection(kind, value, 'full', fullSelection.garden)}
                    />
                  )}
            </div>
          </div>
        </div>
      )}
    </EditorScreen>
  );
}
