import type { ReactNode } from 'react';

import { DraftPicker } from '@/features/drafts/components/DraftPicker';
import { GardenDraftPage } from '@/features/drafts/components/GardenDraftPage';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { FieldScope } from '@/shared/ui/FieldScope';

import { WorkspaceCorrectionEditor } from './WorkspaceCorrectionEditor';
import { WorkspaceDraftEditor } from './WorkspaceDraftEditor';

type Props = { screen: WorkspaceScreen; form: ReactNode; planPrompt: ReactNode };

// What the list says when the draft an address named did not open.
const unopenedKeys: Record<'closed' | 'gone', TranslationKey> = {
  closed: 'workspace.draftReopenRequired',
  gone: 'workspace.draftGone',
};

/** Drafts: the list of drafts, and the open draft or the correction of a record in the layout editor. */
export function WorkspaceDrafts({ screen, form, planPrompt }: Props) {
  const { t } = useI18n();
  const { draftVisible, props, chooserOpen, draft, correction, phone, phoneBedEdit } = screen;
  return (
    <FieldScope prefix={draftVisible ? '' : 'hidden-editor-'}>
      <div hidden={!draftVisible} inert={!draftVisible} className="flex min-h-0 flex-1 flex-col">
        {!phone && planPrompt}
        <div className="min-h-0 flex-1">
          <GardenDraftPage
            active={draftVisible && props.active !== false}
            choosing={!correction && (chooserOpen || !draft)}
            correcting={!!correction}
            header={<WorkspacePageHeader draftPicker />}
            editor={draft && <WorkspaceDraftEditor screen={screen} draft={draft} />}
            correctionEditor={correction && <WorkspaceCorrectionEditor screen={screen} correction={correction} />}
          >
            <DraftPicker
              userId={screen.userId}
              list={{
                drafts: screen.drafts,
                loaded: screen.loaded,
                error: screen.draftListError,
                onRetry: () => void screen.refreshDraftList(),
                closableIds: screen.closableDraftIds,
              }}
              busy={screen.busy || !!screen.action}
              form={screen.inline === 'picker' ? form : undefined}
              actions={{
                onSetClosed: screen.changeDraftClosed,
                onChoose: screen.chooseDraft,
                onNew: () => screen.beginCopy(),
                newLabel: phoneBedEdit && chooserOpen ? t('phone.draftFromRecorded') : undefined,
              }}
              selectionError={screen.bedDraftError ?? (screen.unopenedDraft && t(unopenedKeys[screen.unopenedDraft]))}
            />
          </GardenDraftPage>
        </div>
      </div>
    </FieldScope>
  );
}
