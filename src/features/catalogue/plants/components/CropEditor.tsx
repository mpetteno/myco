import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import { useCropLoad } from '@/features/catalogue/plants/hooks/useCropLoad';
import { useCropSave } from '@/features/catalogue/plants/hooks/useCropSave';
import { draftEdits } from '@/features/catalogue/plants/utils/draftEdits';
import { editorScope } from '@/features/catalogue/plants/utils/editorScope';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import { Hint } from '@/shared/ui/Hint';

import { CropCalendarSection } from './CropCalendarSection';
import { CropCareSection } from './CropCareSection';
import { CropDepthsSection } from './CropDepthsSection';
import { CropDetailsSection } from './CropDetailsSection';
import { CropEditorFooter } from './CropEditorFooter';
import { CropEditorHeading } from './CropEditorHeading';
import { CropEditorSection } from './CropEditorSection';
import { CropLoading } from './CropLoading';
import { CropRelationships } from './CropRelationships';

type Props = {
  userId: string;
  cropId: string;
  cultivarId?: string;
  name: string;
  onBack: () => void;
  onEditingChange?: (editing: boolean) => void;
  navigation?: (catalogue: Catalogue) => ReactNode;
  onReady?: () => void;
};

export function CropEditor({ userId, cropId, cultivarId, name, onBack, onEditingChange, navigation, onReady }: Props) {
  const { t } = useI18n();
  const load = useCropLoad({ userId, cropId, cultivarId });
  const photo = usePhotoDraft();
  const { loaded, draft, setDraft } = load;
  const scope = editorScope(loaded, draft, { cropId, cultivarId });
  // An entry no longer in the catalogue has nothing left to save.
  const dirty =
    !load.missing && !!draft && !!loaded && (JSON.stringify(draft) !== JSON.stringify(loaded.initial) || photo.dirty);
  const save = useCropSave({ scope, photo, dirty, refresh: load.refresh });
  const blocker = saveBlocker(save.needsRefresh, photo.blocked);
  const formRef = useFormLeave({
    dirty,
    pending: save.pending,
    submit: save.submit,
    saveUnavailable: blocker && t(blocker),
    discard: () => {
      photo.change();
      if (loaded) setDraft(structuredClone(loaded.initial));
    },
  });
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const ready = loaded !== undefined;
  useEffect(() => {
    if (ready) {
      detailHeading.current?.focus({ preventScroll: true });
      onReady?.();
    }
  }, [ready, cropId, cultivarId, onReady]);
  useEffect(() => {
    onEditingChange?.(dirty || save.pending);
    return () => onEditingChange?.(false);
  }, [dirty, save.pending, onEditingChange]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  if (load.missing) return <CropLoading error={t('catalogue.entryUnavailable')} onBack={onBack} />;
  if (!scope) return <CropLoading error={load.error} onBack={onBack} onRetry={load.retry} />;
  const editor = { ...scope, pending: save.pending, locked: save.pending || save.needsRefresh };
  const edits = draftEdits(setDraft, save.clearMessage);
  return (
    <form ref={formRef} onSubmit={save.submit} className="space-y-5 pb-3">
      <CropEditorHeading editor={editor} name={name} headingRef={detailHeading} onBack={onBack} />
      {navigation && <fieldset disabled={editor.locked}>{navigation(scope.catalogue)}</fieldset>}
      {cultivarId && (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-200">
          {t('catalogue.inheritPageHint')}
        </p>
      )}
      {scope.admin && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <CropDetailsSection editor={editor} edits={edits} photo={photo} />
      <CropCareSection editor={editor} edits={edits} />
      <CropDepthsSection editor={editor} edits={edits} />
      <CropEditorSection id="crop-companions-heading" title={t('catalogue.companions')}>
        <CropRelationships table="companion_rules" editor={editor} edits={edits} />
      </CropEditorSection>
      <CropEditorSection
        id="crop-rotation-heading"
        title={t('catalogue.label.rotation_rules')}
        description={t('catalogue.rotationPageHint')}
      >
        <CropRelationships table="rotation_rules" editor={editor} edits={edits} />
      </CropEditorSection>
      <CropCalendarSection editor={editor} edits={edits} />
      {scope.admin && (
        <CropEditorFooter
          save={save}
          dirty={dirty}
          photoBlocked={photo.blocked}
          onDiscard={() => {
            photo.change();
            setDraft(structuredClone(scope.initial));
            save.clearFeedback();
          }}
        />
      )}
    </form>
  );
}

// Why the editor cannot save now, for the leave prompt: a saved change whose reload failed, or a photo
// that is invalid or still in the camera.
function saveBlocker(needsRefresh: boolean, photoBlocked: boolean): TranslationKey | undefined {
  if (needsRefresh) return 'translation.savedRefreshFailed';
  return photoBlocked ? 'translation.photoBlocksSave' : undefined;
}
