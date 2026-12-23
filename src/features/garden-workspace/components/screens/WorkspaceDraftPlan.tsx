import type { ReactNode } from 'react';

import type { GardenDraft } from '@/domain/activities/drafts';
import { WorkspaceError } from '@/features/garden-workspace/components/WorkspaceError';
import type { WorkspaceNotices } from '@/features/garden-workspace/types/workspaceHeader';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceDraftPlanParts } from '@/features/garden-workspace/types/workspaceScreens';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import { HeaderMenu } from '@/shared/navigation/HeaderMenu';
import { BackButton } from '@/shared/ui/BackButton';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

type Props = WorkspaceDraftPlanParts & {
  action: WorkspaceAction;
  draft: GardenDraft;
  form: ReactNode;
  /** A phone shows the workspace's error above the planner. */
  notices: WorkspaceNotices;
};

/** The plan of the open draft, filling the workspace. */
export function WorkspaceDraftPlan({ shown, data, commands, heading, action, draft, form, notices }: Props) {
  const { t } = useI18n();
  const { phoneLayout } = shown;
  useBackStep(backLevels.planner, { onClick: commands.close });
  return (
    <div
      data-workspace-screen="draft-plan"
      className="min-h-0 flex-1 [--editor-height:100%] lg:[&>main>[data-page-scroll]]:[container-type:size]"
    >
      <EditorScreen
        scroll
        toolbar={null}
        feedback={phoneLayout ? <WorkspaceError notices={notices} /> : undefined}
        header={
          <PageHeader
            back={
              <BackButton
                label={t(action.surface === 'fullCalendar' ? 'calendar.backToActivities' : 'draft.back')}
                onClick={commands.close}
              />
            }
            actions={<HeaderMenu helpTopic="activities" calendarDisabled={data.busy} />}
          >
            <PageTitle
              ref={heading}
              title={t('planning.title')}
              subtitle={[draft.title, action.garden.beds.find((bed) => bed.id === action.bedId)?.name]
                .filter(Boolean)
                .join(' · ')}
            />
          </PageHeader>
        }
      >
        <div
          className={
            phoneLayout ? 'phone-content' : 'px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-6'
          }
        >
          <div className={action.activity ? 'mx-auto max-w-3xl' : 'mx-auto max-w-[88rem]'}>{form}</div>
        </div>
      </EditorScreen>
    </div>
  );
}
