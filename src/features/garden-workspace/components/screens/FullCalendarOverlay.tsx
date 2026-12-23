import type { ReactNode } from 'react';

import { ShownStatePreview } from '@/features/actual-state/components/ShownStatePreview';
import { VersionActions } from '@/features/actual-state/components/VersionActions';
import { PhoneCalendarSelection } from '@/features/garden-workspace/components/phone/PhoneCalendarSelection';
import type {
  FullCalendarScreen,
  FullCalendarSelectionScreen,
} from '@/features/garden-workspace/types/workspaceScreens';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import { HeaderMenu } from '@/shared/navigation/HeaderMenu';
import { BackButton } from '@/shared/ui/BackButton';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

type Props = FullCalendarScreen & { fullCalendarSelection: FullCalendarSelectionScreen; form: ReactNode };

const selectionPanel =
  'max-h-[55%] min-h-0 shrink-0 overflow-y-auto border-t border-stone-200 p-4 lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l xl:w-96 dark:border-stone-800';

/** What the full calendar shows over itself: a selected activity, or a dialog opened from it. */
export function FullCalendarOverlay({ shown, data, commands, fullCalendarSelection, form }: Props) {
  const { t } = useI18n();
  const { selection } = data;
  const { gardenId, busy, seedbedEvents } = fullCalendarSelection.data;
  useBackStep(backLevels.screen, { onClick: commands.back });
  const formInline = shown.inlineDialogSurface === 'fullCalendar';
  return (
    <EditorScreen
      toolbar={null}
      header={
        <PageHeader
          back={<BackButton label={t('calendar.backToActivities')} onClick={commands.back} />}
          actions={<HeaderMenu helpTopic="calendar" />}
        >
          <PageTitle title={t('calendar.title')} subtitle={selection?.garden.name ?? data.gardenName} />
        </PageHeader>
      }
    >
      {shown.phoneLayout ? (
        <div data-page-scroll className="phone-page-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="phone-content space-y-6">
            {formInline
              ? form
              : selection && <PhoneCalendarSelection {...fullCalendarSelection} selection={selection} />}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {selection && (
            <ShownStatePreview
              shownState={selection.value}
              seedbedEvents={selection.garden.id === gardenId ? seedbedEvents : undefined}
            />
          )}
          <div className={selection ? selectionPanel : 'min-h-0 flex-1 overflow-y-auto p-4'}>
            <div className="mx-auto max-w-xl">
              {formInline
                ? form
                : selection && (
                    <VersionActions
                      shownState={selection.value}
                      variant="calendar"
                      busy={busy}
                      canEditLayout={selection.garden.id === gardenId}
                      onAction={(kind, value) => fullCalendarSelection.commands.act(kind, value, selection.garden)}
                    />
                  )}
            </div>
          </div>
        </div>
      )}
    </EditorScreen>
  );
}
