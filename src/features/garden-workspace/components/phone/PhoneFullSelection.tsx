import { TimelineSelectionActions } from '@/features/actual-state/components/TimelineSelectionActions';
import type { FullSelectionScreen } from '@/features/garden-workspace/types/workspaceScreens';
import type { FullSelection } from '@/features/garden-workspace/types/workspaceTypes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { outlinedCard } from '@/shared/ui/classNames';

import { PhoneActivityDetail } from './PhoneActivityDetail';

type Props = FullSelectionScreen & { selection: FullSelection };

/** On a phone: the activity selected in the full calendar, with the actions on its version folded under it. */
export function PhoneFullSelection({ data, commands, selection }: Props) {
  const { t } = useI18n();
  const ownGarden = selection.garden.id === data.gardenId;
  return (
    <>
      <PhoneActivityDetail
        entry={selection.entry}
        loaded={selection.value}
        recordPending={data.recordPending}
        seedbedEvents={ownGarden ? data.seedbedEvents : undefined}
        onRecord={(value) => commands.act('done', value, selection.garden)}
      />
      {(selection.value.kind === 'recorded' || selection.value.kind === 'planned') && (
        <details className={outlinedCard}>
          <summary className="min-h-11 cursor-pointer content-center font-semibold">
            {t('workspace.versionActions')}
          </summary>
          <TimelineSelectionActions
            compact
            inspection={selection.value}
            busy={data.busy}
            summary="none"
            manageLayout={ownGarden}
            onAction={(kind, value) => commands.act(kind, value, selection.garden)}
          />
        </details>
      )}
    </>
  );
}
