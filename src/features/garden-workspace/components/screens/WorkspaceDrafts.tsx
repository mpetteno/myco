import type { ReactNode } from 'react';

import { DraftList } from '@/features/drafts/components/DraftList';
import { GardenDraftPage } from '@/features/drafts/components/GardenDraftPage';
import { ChooseDraftPrompt } from '@/features/garden-workspace/components/ChooseDraftPrompt';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type {
  CorrectionEditorScreen,
  DraftEditorScreen,
  DraftsScreen,
} from '@/features/garden-workspace/types/draftScreens';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import { messageText } from '@/shared/i18n/i18n';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { KeptScreen } from '@/shared/ui/KeptScreen';

import { WorkspaceCorrectionEditor } from './WorkspaceCorrectionEditor';
import { WorkspaceDraftEditor } from './WorkspaceDraftEditor';

type Props = DraftsScreen & {
  header: HeaderPage;
  draftEditor: DraftEditorScreen;
  correctionEditor: CorrectionEditorScreen;
  form: ReactNode;
};

// What the list says when the draft an address named did not open.
const unopenedKeys: Record<'closed' | 'gone', TranslationKey> = {
  closed: 'workspace.draftReopenRequired',
  gone: 'workspace.draftGone',
};

/** Drafts: the list of drafts, and the open draft or the correction of a record in the layout editor. */
export function WorkspaceDrafts({ model, shown, data, commands, header, draftEditor, correctionEditor, form }: Props) {
  const { t } = useI18n();
  const { draftListOpen, phoneBedEdit } = model;
  const { draft, correction, unopenedDraft } = data;
  return (
    <KeptScreen shown={shown.draftVisible} prefix="hidden-editor-" className="flex min-h-0 flex-1 flex-col">
      {!shown.phoneLayout && <ChooseDraftPrompt notices={header.notices} />}
      <div className="min-h-0 flex-1">
        <GardenDraftPage
          active={shown.draftVisible && shown.active}
          draftListOpen={shown.draftListShown}
          correcting={!!correction}
          header={<WorkspacePageHeader page={header} showsDraftList />}
          editor={draft && <WorkspaceDraftEditor {...draftEditor} header={header} draft={draft} />}
          correctionEditor={
            correction && <WorkspaceCorrectionEditor {...correctionEditor} header={header} correction={correction} />
          }
        >
          <DraftList
            list={{
              drafts: data.drafts,
              loaded: data.loaded,
              error: data.listError,
              onRetry: commands.retryList,
              closableIds: data.closableIds,
            }}
            busy={data.pending}
            form={shown.inlineDialogSurface === 'draftList' ? form : undefined}
            actions={{
              onSetClosed: commands.setClosed,
              onChoose: commands.choose,
              onNew: commands.newDraft,
              newLabel: phoneBedEdit && draftListOpen ? t('phone.draftFromRecorded') : undefined,
            }}
            selectionError={
              model.bedDraftError
                ? messageText(t, model.bedDraftError)
                : unopenedDraft && t(unopenedKeys[unopenedDraft])
            }
          />
        </GardenDraftPage>
      </div>
    </KeptScreen>
  );
}
