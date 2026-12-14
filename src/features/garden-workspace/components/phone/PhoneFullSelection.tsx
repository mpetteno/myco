import { TimelineSelectionActions } from '@/features/actual-state/components/TimelineSelectionActions';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type { FullSelection } from '@/features/garden-workspace/types/workspaceTypes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { outlinedCard } from '@/shared/ui/classNames';

import { PhoneActivityDetail } from './PhoneActivityDetail';

type Props = { screen: WorkspaceScreen; selection: FullSelection };

/** On a phone: the activity selected in the full calendar, with the actions on its version folded under it. */
export function PhoneFullSelection({ screen, selection }: Props) {
  const { t } = useI18n();
  const { busy, action, metadata } = screen;
  const ownGarden = selection.garden.id === metadata.id;
  return (
    <>
      <PhoneActivityDetail
        entry={selection.entry}
        loaded={selection.value}
        recordPending={busy || !!action}
        seedbedEvents={ownGarden ? screen.seedbedEvents : undefined}
        onRecord={(value) => screen.handleSelection('done', value, 'full', selection.garden)}
      />
      {(selection.value.kind === 'recorded' || selection.value.kind === 'planned') && (
        <details className={outlinedCard}>
          <summary className="min-h-11 cursor-pointer content-center font-semibold">
            {t('workspace.versionActions')}
          </summary>
          <TimelineSelectionActions
            compact
            inspection={selection.value}
            busy={busy}
            summary="none"
            manageLayout={ownGarden}
            onAction={(kind, value) => screen.handleSelection(kind, value, 'full', selection.garden)}
          />
        </details>
      )}
    </>
  );
}
