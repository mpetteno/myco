import type { ReactNode } from 'react';

import { TimelinePreview } from '@/features/actual-state/components/TimelinePreview';
import { TimelineSelectionActions } from '@/features/actual-state/components/TimelineSelectionActions';
import { PhoneFullSelection } from '@/features/garden-workspace/components/phone/PhoneFullSelection';
import type { FullCalendarScreen, FullSelectionScreen } from '@/features/garden-workspace/types/workspaceScreens';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

type Props = FullCalendarScreen & { fullSelection: FullSelectionScreen; form: ReactNode };

const selectionPanel =
  'max-h-[55%] min-h-0 shrink-0 overflow-y-auto border-t border-stone-200 p-4 lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l xl:w-96 dark:border-stone-800';

/** What the full calendar shows over itself: a selected activity, or a dialog opened from it. */
export function WorkspaceFullOverlay({ shown, data, commands, fullSelection, form }: Props) {
  const { t } = useI18n();
  const { selection } = data;
  const { gardenId, busy, seedbedEvents } = fullSelection.data;
  const inline = shown.inline === 'full';
  return (
    <EditorScreen
      toolbar={null}
      header={
        <PageHeader
          back={<BackButton label={t('workspace.backWork')} onClick={commands.back} />}
          actions={
            <>
              <ThemeToggle />
              <WorkspaceNav />
            </>
          }
        >
          <PageTitle title={t('timeline.calendar')} subtitle={selection?.garden.name ?? data.gardenName} />
        </PageHeader>
      }
    >
      {shown.phone ? (
        <div data-page-scroll className="phone-page-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="phone-content space-y-6">
            {inline ? form : selection && <PhoneFullSelection {...fullSelection} selection={selection} />}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {selection && (
            <TimelinePreview
              inspection={selection.value}
              seedbedEvents={selection.garden.id === gardenId ? seedbedEvents : undefined}
            />
          )}
          <div className={selection ? selectionPanel : 'min-h-0 flex-1 overflow-y-auto p-4'}>
            <div className="mx-auto max-w-xl">
              {inline
                ? form
                : selection && (
                    <TimelineSelectionActions
                      inspection={selection.value}
                      busy={busy}
                      manageLayout={selection.garden.id === gardenId}
                      onAction={(kind, value) => fullSelection.commands.act(kind, value, selection.garden)}
                    />
                  )}
            </div>
          </div>
        </div>
      )}
    </EditorScreen>
  );
}
