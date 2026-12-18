import type { ReactNode } from 'react';

import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

type Props = {
  screen: WorkspaceScreen;
  action: WorkspaceAction;
  draft: GardenDraft;
  form: ReactNode;
  feedback: ReactNode;
};

/** The plan of the open draft, filling the workspace. */
export function WorkspaceStandalonePlanner({ screen, action, draft, form, feedback }: Props) {
  const { t } = useI18n();
  const { phone, plannerHeading } = screen;
  return (
    <div
      data-workspace-screen="draft-planner"
      className="min-h-0 flex-1 [--editor-height:100%] lg:[&>main>[data-page-scroll]]:[container-type:size]"
    >
      <EditorScreen
        scroll
        toolbar={null}
        feedback={phone ? feedback : undefined}
        header={
          <PageHeader
            back={
              <BackButton
                label={t(action.surface === 'full' ? 'workspace.backWork' : 'workspace.backDraft')}
                onClick={() => screen.request(() => screen.send({ type: 'dialogClosed' }))}
              />
            }
            actions={
              <>
                <ThemeToggle />
                <WorkspaceNav onOpenCalendar={screen.openCalendarFromMenu} calendarDisabled={screen.busy} />
              </>
            }
          >
            <PageTitle
              ref={plannerHeading}
              title={t('timeline.plan')}
              subtitle={[draft.title, action.garden.beds.find((bed) => bed.id === action.bedId)?.name]
                .filter(Boolean)
                .join(' · ')}
            />
          </PageHeader>
        }
      >
        <div
          className={phone ? 'phone-content' : 'px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-6'}
        >
          <div className={action.task ? 'mx-auto max-w-3xl' : 'mx-auto max-w-[88rem]'}>{form}</div>
        </div>
      </EditorScreen>
    </div>
  );
}
